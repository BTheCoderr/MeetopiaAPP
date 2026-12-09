import { api, API_URL } from './api'
import { createEdgeClient, EDGE_PILOT_ORIGIN, EDGE_STAGING_WEB_ORIGIN, EDGE_PRODUCTION_WEB_ORIGIN, EDGE_PRODUCTION_ORIGIN, type EdgeSocket, type EdgeToken } from '../../../../shared/edgeTransport'

export function createMobileEdgePilot() {
  const productionPilot = process.env.EXPO_PUBLIC_EDGE_PRODUCTION_PILOT === 'true'
  const origin = productionPilot ? EDGE_PRODUCTION_ORIGIN : EDGE_PILOT_ORIGIN
  const apiOrigin = productionPilot ? EDGE_PRODUCTION_WEB_ORIGIN : EDGE_STAGING_WEB_ORIGIN
  if ((productionPilot ? process.env.EXPO_PUBLIC_STAGING === 'true' : process.env.EXPO_PUBLIC_STAGING !== 'true') ||
      process.env.EXPO_PUBLIC_MEETOPIA_EDGE_ENABLED !== 'true' ||
      process.env.EXPO_PUBLIC_EDGE_SIGNALING_URL !== origin || API_URL !== apiOrigin) {
    throw new Error('Edge pilot disabled')
  }
  return createEdgeClient({
    origin, productionPilot,
    getToken: () => api<EdgeToken>('/api/auth/edge-token'),
    socketFactory: (url, protocols) => new WebSocket(url, protocols) as unknown as EdgeSocket,
  })
}
