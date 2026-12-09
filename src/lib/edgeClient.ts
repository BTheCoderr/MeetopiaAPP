'use client'
import { createEdgeClient, EDGE_PILOT_ORIGIN, EDGE_STAGING_WEB_ORIGIN, EDGE_PRODUCTION_WEB_ORIGIN, EDGE_PRODUCTION_ORIGIN, type EdgeSocket, type EdgeToken } from '../../shared/edgeTransport'

export function createWebEdgePilot() {
  const productionPilot = process.env.NEXT_PUBLIC_EDGE_PRODUCTION_PILOT === 'true'
  const origin = productionPilot ? EDGE_PRODUCTION_ORIGIN : EDGE_PILOT_ORIGIN
  const webOrigin = productionPilot ? EDGE_PRODUCTION_WEB_ORIGIN : EDGE_STAGING_WEB_ORIGIN
  if (process.env.NEXT_PUBLIC_MEETOPIA_EDGE_ENABLED !== 'true' ||
      process.env.NEXT_PUBLIC_EDGE_SIGNALING_URL !== origin ||
      typeof window === 'undefined' || window.location.origin !== webOrigin) {
    throw new Error('Edge pilot disabled')
  }
  return createEdgeClient({
    origin, productionPilot,
    getToken: async () => {
      const r = await fetch('/api/auth/edge-token', { credentials: 'same-origin', cache: 'no-store', redirect: 'manual' })
      if (!r.ok) throw new Error('Edge account unavailable')
      return await r.json() as EdgeToken
    },
    socketFactory: (url, protocols) => new WebSocket(url, protocols) as unknown as EdgeSocket,
  })
}
