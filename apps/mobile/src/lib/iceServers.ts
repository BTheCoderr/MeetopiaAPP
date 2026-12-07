import Constants from 'expo-constants'

const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

export function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [...STUN_SERVERS]
  const turnUrls = (process.env.EXPO_PUBLIC_TURN_URL ?? '').split(',').map(url => url.trim()).filter(url => /^turns?:/i.test(url))
  const turnUser = process.env.EXPO_PUBLIC_TURN_USERNAME
  const turnCred = process.env.EXPO_PUBLIC_TURN_CREDENTIAL
  if (turnUrls.length && turnUser && turnCred) {
    servers.push({ urls: turnUrls, username: turnUser, credential: turnCred })
  }
  return servers
}

export const fallbackConfigurations: RTCConfiguration[] = [
  { iceServers: getIceServers(), iceCandidatePoolSize: 10 },
  { iceServers: getIceServers().filter((server, index) => index === 0 || Boolean(server.credential)), iceCandidatePoolSize: 5 },
]

/**
 * A packaged iPhone is not the developer's laptop: localhost would silently
 * target the phone itself. Use the documented deployed signaling endpoint
 * unless the developer explicitly configures a LAN URL.
 */
export function getSocketUrl(): string {
  const configured = process.env.EXPO_PUBLIC_SOCKET_URL ??
    (Constants.expoConfig?.extra?.socketUrl as string | undefined)
  const candidate = typeof configured === 'string' ? configured.trim().replace(/\/$/, '') : ''
  if (process.env.EXPO_PUBLIC_STAGING === 'true') {
    if (!candidate) throw new Error('Staging app has no dedicated signaling endpoint.')
    const endpoint = new URL(candidate)
    if (endpoint.protocol !== 'https:' || endpoint.hostname === 'meetopia-signaling-v2.onrender.com') {
      throw new Error('Staging app refuses the production signaling service.')
    }
  }
  if (candidate && /^https?:\/\//i.test(candidate)) return candidate
  return 'https://meetopia-signaling-v2.onrender.com'
}
