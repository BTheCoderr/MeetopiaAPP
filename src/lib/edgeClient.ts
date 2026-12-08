'use client'
import { createEdgeClient, EDGE_PILOT_ORIGIN, EDGE_STAGING_WEB_ORIGIN, type EdgeSocket, type EdgeToken } from '../../shared/edgeTransport'

export function createWebEdgePilot() {
  if (process.env.NEXT_PUBLIC_MEETOPIA_EDGE_ENABLED !== 'true' ||
      process.env.NEXT_PUBLIC_EDGE_SIGNALING_URL !== EDGE_PILOT_ORIGIN ||
      typeof window === 'undefined' || window.location.origin !== EDGE_STAGING_WEB_ORIGIN) {
    throw new Error('Edge pilot disabled')
  }
  return createEdgeClient({
    origin: EDGE_PILOT_ORIGIN,
    getToken: async () => {
      const r = await fetch('/api/auth/edge-token', { credentials: 'same-origin', cache: 'no-store', redirect: 'manual' })
      if (!r.ok) throw new Error('Edge account unavailable')
      return await r.json() as EdgeToken
    },
    socketFactory: (url, protocols) => new WebSocket(url, protocols) as unknown as EdgeSocket,
  })
}
