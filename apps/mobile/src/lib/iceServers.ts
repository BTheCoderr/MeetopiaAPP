import Constants from 'expo-constants'
import { api } from './api'

const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

export async function getIceConfiguration(relayOnly = false): Promise<RTCConfiguration> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const data = await api<{ iceServers: RTCIceServer[] }>('/api/auth/turn', { signal: controller.signal })
    if (Array.isArray(data.iceServers) && data.iceServers.length) return relayOnly ? { iceServers: data.iceServers, iceTransportPolicy: 'relay', iceCandidatePoolSize: 0 } : { iceServers: [...STUN_SERVERS, ...data.iceServers], iceCandidatePoolSize: 0 }
  } catch { /* Direct connectivity remains possible without relay. */ }
  finally { clearTimeout(timer) }
  if (relayOnly) throw new Error('Authenticated TURN relay unavailable.')
  return { iceServers: STUN_SERVERS, iceCandidatePoolSize: 0 }
}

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
