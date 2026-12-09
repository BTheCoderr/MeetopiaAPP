import { createMediaLeaseWatchdog, type MediaStreamLike, type PeerLike } from './edgeMediaLease'

// Deliberately separate from the shipped Socket.IO transport. No implicit fallback
// or production origin. The staging pilot is opt-in on both platforms.
export const EDGE_PILOT_ORIGIN = 'https://meetopia-edge-prototype.meetopia-baheem.workers.dev'
export const EDGE_STAGING_WEB_ORIGIN = 'https://meetopia-stage-web-e25e.onrender.com'
export const EDGE_PRODUCTION_WEB_ORIGIN = 'https://meetopia-live.netlify.app'
export const EDGE_PRODUCTION_ORIGIN = 'https://meetopia-edge-production.meetopia-baheem.workers.dev'
export type EdgeToken = { token: string; expiresAt: number }
export type EdgeEvent = { type: string; [key: string]: unknown }
export type EdgeSocket = {
  readyState: number; protocol: string
  onopen: (() => void) | null; onmessage: ((event: { data: unknown }) => void) | null
  onerror: (() => void) | null; onclose: (() => void) | null
  send: (data: string) => void; close: () => void
}
type MediaOptions = {
  getPeer: () => PeerLike | null; getStreams: () => (MediaStreamLike | null)[]
  onEvent: (event: EdgeEvent) => void; onTerminated: (reason: string) => void
}
const roomIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ticketPattern = /^[0-9a-f]{64}$/

export function createEdgeClient(options: {
  origin: string; productionPilot?: boolean; getToken: () => Promise<EdgeToken>; socketFactory: (url: string, protocols: string[]) => EdgeSocket
  request?: typeof fetch
}) {
  if (options.origin !== (options.productionPilot ? EDGE_PRODUCTION_ORIGIN : EDGE_PILOT_ORIGIN)) throw new Error('Unapproved edge pilot origin')
  const request = options.request ?? fetch
  async function token(): Promise<EdgeToken> {
    const t = await options.getToken()
    if (!t || typeof t.token !== 'string' || !t.token || t.token.length > 65536 ||
        !Number.isSafeInteger(t.expiresAt) || t.expiresAt <= Date.now() || t.expiresAt > Date.now() + 315000) throw new Error('Invalid edge token')
    return t
  }
  async function rpc(op: string, fields: Record<string, unknown> = {}, supplied?: EdgeToken): Promise<Record<string, unknown>> {
    const t = supplied ?? await token()
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 8000)
    try {
      const res = await request(options.origin + '/v1/match', {
        method: 'POST', credentials: 'omit', redirect: 'manual', cache: 'no-store',
        headers: { Authorization: 'Bearer ' + t.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, op }), signal: controller.signal,
      })
      if (![200, 403, 409].includes(res.status)) throw new Error('Edge matchmaking unavailable')
      const result = await res.json()
      if (!result || typeof result.code !== 'string') throw new Error('Invalid edge response')
      return result
    } finally { clearTimeout(timeout) }
  }
  async function openRoom(roomId: string, media: MediaOptions) {
    if (!roomIdPattern.test(roomId)) throw new Error('Invalid room')
    const t = await token(), result = await rpc('ticket', { roomId }, t)
    if (result.code !== 'ticket' || typeof result.ticket !== 'string' || !ticketPattern.test(result.ticket) ||
        typeof result.expiresAt !== 'number' || result.expiresAt <= Date.now()) throw new Error('Room admission denied')
    const socket = options.socketFactory(options.origin.replace(/^https:/, 'wss:') + '/v1/room/' + roomId, ['meetopia-edge-v1', 'ticket.' + result.ticket])
    let stopped = false, introduced = false, exp = t.expiresAt, pendingExpiry = 0
    let renewal: ReturnType<typeof setTimeout> | undefined, ack: ReturnType<typeof setTimeout> | undefined
    let admission: ReturnType<typeof setTimeout> | undefined
    const watchdog = createMediaLeaseWatchdog({
      getPeer: media.getPeer, getStreams: media.getStreams,
      closeSignaling: () => { if (socket.readyState < 2) socket.close() },
      onTerminated: reason => {
        stopped = true; clearTimeout(renewal); clearTimeout(ack); clearTimeout(admission)
        media.onTerminated(reason)
      },
    })
    function stop() { watchdog.dispose() }
    function send(event: EdgeEvent) {
      if (stopped || socket.readyState !== 1) return false
      try { const wire = JSON.stringify(event); if (wire.length > 32000) return false; socket.send(wire); return true } catch { stop(); return false }
    }
    function schedule() {
      clearTimeout(renewal)
      if (!stopped) renewal = setTimeout(() => { void refresh() }, Math.max(0, exp - Date.now() - 45000))
    }
    async function refresh() {
      if (stopped || pendingExpiry) return
      try {
        const next = await token()
        if (stopped) return
        if (next.expiresAt <= exp) throw new Error('Token did not renew')
        pendingExpiry = next.expiresAt
        if (!send({ type: 'refresh-token', token: next.token })) throw new Error('Renewal unavailable')
        ack = setTimeout(stop, 7000)
      } catch { stop() }
    }
    admission = setTimeout(stop, 35000)
    socket.onopen = () => {
      if (socket.protocol !== 'meetopia-edge-v1') return stop()
      schedule()
    }
    socket.onerror = socket.onclose = () => watchdog.onTransportClosed()
    socket.onmessage = event => {
      if (stopped || typeof event.data !== 'string' || event.data.length > 32000) return
      let m: EdgeEvent
      try { m = JSON.parse(event.data); if (!m || typeof m.type !== 'string') return } catch { return stop() }
      if (m.type === 'introduction') { introduced = true; clearTimeout(admission) }
      watchdog.receive(m)
      if (stopped) return
      if (m.type === 'token-renewed') {
        if (!pendingExpiry || m.expiresAt !== pendingExpiry) return stop()
        exp = pendingExpiry; pendingExpiry = 0; clearTimeout(ack); schedule()
      }
      if (['offer', 'answer', 'ice'].includes(m.type) && !watchdog.canUseMedia()) return
      if (['vibe-room-state','vibe-recorded','mutual-vibe','room-chat'].includes(m.type) && !watchdog.canUseMedia()) return
      media.onEvent(m)
    }
    return {
      accept: () => introduced && send({ type: 'accept' }),
      sendSignal: (type: 'offer' | 'answer' | 'ice', payload: unknown) =>
        watchdog.canUseMedia() && send({ type, payload }),
      sendVibe: (type: 'vibe-room-next' | 'vibe-room-answer' | 'vibe-room-contribute' | 'vibe-room-approve', fields: { choice?: string; revision?: number; share?: boolean } = {}) =>
        watchdog.canUseMedia() && send({ ...fields, type, sessionId: roomId }),
      sendRoomChat: (content: string) => content.trim().length>0 && content.length<=1000 && watchdog.canUseMedia() && send({type:'room-chat',content}),
      tapVibe: () => watchdog.canUseMedia() && send({ type: 'vibe-tap', sessionId: roomId }),
      canUseMedia: watchdog.canUseMedia, onForeground: watchdog.onForeground,
      leave: () => { send({ type: 'leave' }); stop(); void rpc('leave').catch(() => {}) },
      dispose: stop,
    }
  }
  return {
    threadActivity: (connectionId: string, typing?: boolean) => rpc('thread-activity', { connectionId, typing }),
    threadSnapshot: (connectionId: string) => rpc('thread', { connectionId, action: 'snapshot' }),
    threadMessage: (connectionId: string, messageId: string) => rpc('thread', { connectionId, action: 'message', messageId }),
    threadRead: (connectionId: string, messageIds: string[]) => rpc('thread', { connectionId, action: 'read', messageIds }),
    threadPresence: (connectionId: string) => rpc('thread', { connectionId, action: 'presence' }),
    threadHeartbeat: (connectionId: string) => rpc('thread', { connectionId, action: 'heartbeat' }),
    directInvite: (connectionId: string) => rpc('direct-invite', { connectionId }),
    directStatus: () => rpc('direct-status'),
    directAnswer: (callId: string, accept: boolean) => rpc('direct-answer', { callId, accept }),
    directCancel: (callId: string) => rpc('direct-cancel', { callId }),
    join: (theme: string) => rpc('join', { theme }), status: () => rpc('status'),
    answer: (invitationId: string, accept: boolean) => rpc('answer', { invitationId, accept }),
    leave: () => rpc('leave'), openRoom,
  }
}
