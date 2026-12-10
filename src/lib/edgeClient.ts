'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { selectEdgeRoute, type EdgeRoute } from '../../shared/edgeRollout'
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

export function useWebEdgeRoute(): EdgeRoute {
  const enabled = process.env.NEXT_PUBLIC_MEETOPIA_EDGE_ENABLED === 'true'
  const pathname = usePathname()
  const [result,setResult] = useState<{path:string;route:EdgeRoute}|null>(null)
  useEffect(()=>{
    if(!enabled)return
    let active=true, seq=0
    const check=async()=>{
      const n=++seq
      const route=await selectEdgeRoute(true,async()=> {
        const r=await fetch('/api/auth/edge-token',{credentials:'same-origin',cache:'no-store',redirect:'manual'})
        return r.status
      })
      if(active&&n===seq)setResult({path:pathname,route})
    }
    void check()
    const visible=()=>{if(!document.hidden)void check()}
    document.addEventListener('visibilitychange',visible)
    return()=>{active=false;document.removeEventListener('visibilitychange',visible)}
  },[enabled,pathname])
  return !enabled?'legacy':result?.path===pathname?result.route:'checking'
}
