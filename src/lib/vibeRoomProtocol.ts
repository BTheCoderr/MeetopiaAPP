import type { Socket } from 'socket.io-client'

export const VIBE_ROOM_PROTOCOL = 3 as const
export type VibeReadiness = 'ready' | 'disconnected' | 'auth-required' | 'auth-unavailable' | 'update-required' | 'timeout' | 'invalid-reply'

// Never emit a search until the server acknowledges the current signed account.
export async function checkVibeRoomServer(socket: Socket): Promise<VibeReadiness> {
  if (!socket.connected) return 'disconnected'
  let token: string
  try {
    const response = await fetch('/api/auth/socket-token', {
      credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    })
    if (response.status === 401 || response.status === 403) return 'auth-required'
    if (!response.ok) return 'auth-unavailable'
    const data: { token?: unknown } = await response.json()
    if (typeof data.token !== 'string' || !data.token) return 'auth-unavailable'
    token = data.token
  } catch { return 'auth-unavailable' }
  if (!socket.connected) return 'disconnected'
  try {
    const reply = await socket.timeout(12000).emitWithAck('vibe-room-hello', {
      version: VIBE_ROOM_PROTOCOL, token,
    }) as { protocol?: unknown; status?: unknown } | null
    if (!socket.connected) return 'disconnected'
    if (reply?.status === 'reauthenticate') return 'auth-required'
    if (reply?.status === 'update-required' || (typeof reply?.protocol === 'number' && reply.protocol !== VIBE_ROOM_PROTOCOL)) return 'update-required'
    if (reply?.protocol === VIBE_ROOM_PROTOCOL && reply.status === 'ready') return 'ready'
    return 'invalid-reply'
  } catch { return socket.connected ? 'timeout' : 'disconnected' }
}

export function vibeReadinessMessage(result: VibeReadiness): string {
  switch (result) {
    case 'auth-required': return 'Your video session needs to be refreshed. Sign in again.'
    case 'auth-unavailable': return 'Could not verify your video session. Please try again.'
    case 'update-required': return 'The video server and app versions do not match.'
    case 'timeout': return 'The video server did not answer the introduction check. Please try again.'
    case 'invalid-reply': return 'The video server returned an unexpected response. Please try again.'
    default: return 'Your video connection is not ready. Please try again.'
  }
}

export async function confirmVibeRoomServer(socket: Socket): Promise<boolean> {
  return (await checkVibeRoomServer(socket)) === 'ready'
}
