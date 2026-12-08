import { api, API_URL } from './api'
import { createEdgeClient, EDGE_PILOT_ORIGIN, EDGE_STAGING_WEB_ORIGIN, type EdgeSocket, type EdgeToken } from '../../../../shared/edgeTransport'

export function createMobileEdgePilot() {
  if (process.env.EXPO_PUBLIC_STAGING !== 'true' ||
      process.env.EXPO_PUBLIC_MEETOPIA_EDGE_ENABLED !== 'true' ||
      process.env.EXPO_PUBLIC_EDGE_SIGNALING_URL !== EDGE_PILOT_ORIGIN || API_URL !== EDGE_STAGING_WEB_ORIGIN) {
    throw new Error('Edge pilot disabled')
  }
  return createEdgeClient({
    origin: EDGE_PILOT_ORIGIN,
    getToken: () => api<EdgeToken>('/api/auth/edge-token'),
    socketFactory: (url, protocols) => new WebSocket(url, protocols) as unknown as EdgeSocket,
  })
}
