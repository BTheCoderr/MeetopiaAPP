import { type createEdgeClient, type EdgeEvent } from './edgeTransport'
import type { MediaStreamLike, PeerLike } from './edgeMediaLease'
import type { VibeRoomState } from './edgeVibeTypes'

type Client = ReturnType<typeof createEdgeClient>
type Room = Awaited<ReturnType<Client['openRoom']>>
export type PilotState = { phase: 'idle'|'searching'|'offered'|'joining'|'introduced'|'accepted'|'connecting'|'live'|'ended'; message: string; vibe?: VibeRoomState; vibeError?: string; vibeRecorded?: boolean; connectionId?: string; invitation?: { id: string; sharedInterests: string[]; accepted: boolean } }
export type PilotMedia = {
  peer: PeerLike; streams: () => (MediaStreamLike | null)[]
  offer: () => Promise<unknown>; answer: (offer: unknown) => Promise<unknown>
  receiveAnswer: (answer: unknown) => Promise<void>; ice: (candidate: unknown) => Promise<void>
}
export function createEdgePilot(options: {
  client: Client
  prepareMedia: (callbacks: { ice: (candidate: unknown) => void; connected: () => void; failed: () => void }) => Promise<PilotMedia>
  onState: (state: PilotState) => void
}) {
  let state: PilotState = { phase: 'idle', message: 'Select a theme to begin.' }
  let room: Room | null = null, media: PilotMedia | null = null
  let generation = 0, polling: ReturnType<typeof setTimeout> | undefined
  let busy = false, stopped = false, currentRoom = '', preparing = false
  let work = Promise.resolve(), pendingIce: unknown[] = [], remoteReady = false
  const publish = (next: PilotState) => { state = next; options.onState(next) }
  function clean(m: PilotMedia | null) {
    try { m?.peer.close() } catch {}
    try { for (const stream of m?.streams() ?? []) for (const track of stream?.getTracks() ?? []) { try { track.stop() } catch {} } } catch {}
  }
  function end(reason = 'Session ended.', notify = true) {
    if (stopped) return
    stopped = true; generation++; clearTimeout(polling)
    const previous = room; room = null; clean(media); media = null
    if (notify) previous?.leave(); else previous?.dispose()
    if (notify && !previous) void options.client.leave().catch(() => {})
    publish({ phase: 'ended', message: reason })
  }
  function active(g: number) { return g === generation && !stopped }
  function enqueue(fn: () => Promise<void>) {
    const g = generation
    work = work.then(async () => { if (active(g)) await fn() }).catch(() => { if (active(g)) end('Media connection ended.') })
  }
  async function flushIce() {
    if (!media || !remoteReady) return
    for (const candidate of pendingIce.splice(0)) await media.ice(candidate)
  }
  function event(m: EdgeEvent) {
    if (stopped) return
    if (m.type === 'introduction') publish({ phase: 'introduced', message: 'Both accounts are ready. Confirm before starting camera and microphone.' })
    if (m.type === 'consented') {
      if (preparing || typeof m.offerer !== 'boolean') return
      preparing = true
      const g = generation
      publish({ phase: 'connecting', message: 'Opening camera and microphone…' })
      enqueue(async () => {
        if (!room?.canUseMedia()) throw new Error('authorization expired')
        const local = await options.prepareMedia({
          ice: candidate => { if (active(g) && room?.canUseMedia()) room.sendSignal('ice', candidate) },
          connected: () => { if (active(g) && room?.canUseMedia()) publish({ ...state, phase: 'live', message: 'Video connected.' }) },
          failed: () => { if (active(g)) end('Video connection failed.') },
        })
        if (!active(g) || !room?.canUseMedia()) { clean(local); if (active(g)) end('Authorization expired.'); return }
        media = local
        if (m.offerer) {
          const offer = await local.offer()
          if (active(g) && !room?.sendSignal('offer', offer)) throw new Error('offer rejected')
        }
      })
    }
    if (m.type === 'offer' || m.type === 'answer' || m.type === 'ice') enqueue(async () => {
      if (!room?.canUseMedia() || !media) throw new Error('media unavailable')
      const g = generation
      if (m.type === 'offer') {
        const answer = await media.answer(m.payload); remoteReady = true; await flushIce()
        if (active(g) && !room?.sendSignal('answer', answer)) throw new Error('answer rejected')
      } else if (m.type === 'answer') {
        await media.receiveAnswer(m.payload); remoteReady = true; await flushIce()
      } else if (remoteReady) await media.ice(m.payload)
      else { if (pendingIce.length >= 100) throw new Error('too many candidates'); pendingIce.push(m.payload) }
    })
    if (m.type === 'vibe-room-state' && room?.canUseMedia()) {
      const v = m.payload as VibeRoomState | undefined
      if (v && v.sessionId === currentRoom && Number.isInteger(v.index) && v.index >= 0 && v.index <= 3 && v.total === 4 && typeof v.completed === 'boolean') publish({ ...state, vibe: v, vibeError: undefined })
    }
    if (m.type === 'vibe-recorded' && state.vibe?.completed) publish({ ...state, vibeRecorded: true, vibeError: undefined })
    if (m.type === 'mutual-vibe' && state.vibe?.completed && typeof m.connectionId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(m.connectionId)) publish({ ...state, connectionId: m.connectionId, vibeError: undefined })
    if (m.type === 'error' && m.code === 'connection_save_failed') publish({ ...state, vibeRecorded: false, vibeError: 'Could not save your Connection. Try Vibe again.' })
    if (m.type === 'error' && m.code === 'invalid_vibe_action') publish({ ...state, vibeError: 'That activity action is no longer available.' })
    if (m.type === 'error' && m.code === 'authorization_required') end('Video authorization expired.')
  }
  async function apply(result: Record<string, unknown>, g: number) {
    if (!active(g)) return
    if (result.code === 'offered') {
      const i = result.invitation as { id?: unknown; sharedInterests?: unknown; accepted?: unknown }
      if (!i || typeof i.id !== 'string' || !Array.isArray(i.sharedInterests) || !i.sharedInterests.every(x => typeof x === 'string')) throw new Error('invalid invitation')
      publish({ phase: 'offered', message: 'A compatible introduction is available.', invitation: { id: i.id, sharedInterests: i.sharedInterests, accepted: i.accepted === true } })
    } else if ((result.code === 'approved' || result.code === 'room_active') && typeof result.roomId === 'string') {
      if (currentRoom) return
      currentRoom = result.roomId; clearTimeout(polling)
      publish({ phase: 'joining', message: 'Joining private test room…' })
      const opened = await options.client.openRoom(currentRoom, {
        getPeer: () => media?.peer ?? null, getStreams: () => media?.streams() ?? [],
        onEvent: event, onTerminated: () => end('Video authorization ended.', false),
      })
      if (!active(g)) opened.dispose(); else room = opened
    } else if (result.code === 'searching' || result.code === 'retry' || result.code === 'recorded') {
      if (result.code === 'searching') publish({ phase: 'searching', message: 'Searching for a compatible test account…' })
    } else if (result.code === 'idle' || result.code === 'declined' || result.code === 'cancelled') {
      end('Introduction ended. Reopen the pilot to try again.')
    } else throw new Error('matchmaking unavailable')
  }
  function poll(g: number) {
    clearTimeout(polling)
    if (!active(g) || currentRoom) return
    polling = setTimeout(async () => {
      if (!active(g)) return
      if (!busy) {
        busy = true
        try { await apply(await options.client.status(), g) } catch { if (active(g)) end('Matchmaking unavailable.') } finally { busy = false }
      }
      poll(g)
    }, 2000)
  }
  return {
    async start(theme: string) {
      if (state.phase !== 'idle' || busy || stopped) return
      const g = ++generation; busy = true
      publish({ phase: 'searching', message: 'Searching…' })
      try { await apply(await options.client.join(theme), g); poll(g) }
      catch { if (active(g)) end('Unable to start the pilot.') } finally { busy = false }
    },
    async answer(accept: boolean) {
      if (state.phase !== 'offered' || !state.invitation || state.invitation.accepted || busy || stopped) return
      const g = generation, invitation = state.invitation; busy = true
      if (accept) publish({ ...state, invitation: { ...invitation, accepted: true } })
      try { await apply(await options.client.answer(invitation.id, accept), g); poll(g) }
      catch { if (active(g)) end('Introduction unavailable.') } finally { busy = false }
    },
    confirm() {
      if (state.phase === 'introduced' && room?.accept()) publish({ phase: 'accepted', message: 'Waiting for the other participant…' })
    },
    nextVibe: () => { if (state.vibe && !state.vibe.completed) room?.sendVibe('vibe-room-next') },
    answerVibe: (choice: string) => { if (state.vibe?.index === 1) room?.sendVibe('vibe-room-answer', { choice }) },
    contributeVibe: (choice: string) => { if (state.vibe?.index === 3) room?.sendVibe('vibe-room-contribute', { choice }) },
    approveVibe: () => { if (state.vibe?.bridge?.proposal && !state.vibe.completed) room?.sendVibe('vibe-room-approve', { revision: state.vibe.bridge.revision, share: true }) },
    tapVibe: () => { if (state.vibe?.completed && !state.connectionId) room?.tapVibe() },
    leave: () => end(), dispose: () => end('Session closed.'),
    onForeground: () => room?.onForeground(),
    onBackground: () => { if (state.phase !== 'idle' && state.phase !== 'ended') end('Pilot closed while in background.') },
  }
}
