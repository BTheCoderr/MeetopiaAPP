import { useCallback, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { selectEdgeRoute, type EdgeRoute } from '../../../../shared/edgeRollout'
import { api, API_URL, ApiError } from './api'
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

export function useMobileEdgeRoute(): EdgeRoute {
  const enabled=process.env.EXPO_PUBLIC_MEETOPIA_EDGE_ENABLED==='true'
  const [route,setRoute]=useState<EdgeRoute>('checking')
  useFocusEffect(useCallback(()=>{
    if(!enabled)return
    let active=true,seq=0
    setRoute('checking')
    const check=async()=>{
      const n=++seq
      const next=await selectEdgeRoute(true,async()=>{
        try{await api<EdgeToken>('/api/auth/edge-token');return 200}
        catch(e){if(e instanceof ApiError)return e.status;throw e}
      })
      if(active&&seq===n)setRoute(next)
    }
    void check()
    const sub=AppState.addEventListener('change',s=>{if(s==='active')void check()})
    return()=>{active=false;sub.remove()}
  },[enabled]))
  return enabled?route:'legacy'
}
