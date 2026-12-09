'use client'

import { useEffect, useMemo, useState } from 'react'
import { createWebEdgePilot, useWebEdgeRoute } from '@/lib/edgeClient'
import { getSocketUrl } from '@/lib/socketUrl'
import { io, Socket } from 'socket.io-client'
import { usePathname, useRouter } from 'next/navigation'

type IncomingCall = {
  inviteId: string
  connectionId: string
  callerUserId: string
  callerDisplayName: string
  expiresAt?: number
}

type RealtimeMessagePayload = {
  connectionId: string
  senderDisplayName?: string
  message: {
    id: string
    content: string
    createdAt: string
    readAt?: string | null
    senderId: string
    receiverId: string
    mine: boolean
  }
}

export default function IncomingConnectionCall() {
  const edgeRoute = useWebEdgeRoute()
  const pathname = usePathname()
  const router = useRouter()
  const [socket, setSocket] = useState<Socket | null>(null)
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  const enabled = useMemo(
    () => pathname !== '/chat/video' && pathname !== '/edge-pilot' && !pathname.startsWith('/auth/'),
    [pathname]
  )

  useEffect(() => {
    if (!enabled) return

    let cancelled = false

    let interval = 0
    const heartbeat = async () => {
      try {
        const response = await fetch('/api/presence/heartbeat', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
        })
        if (response.status === 401) window.clearInterval(interval)
      } catch {
        // Presence falls back to last known activity if this heartbeat misses.
      }
    }

    void heartbeat()
    interval = window.setInterval(() => {
      if (!cancelled && document.visibilityState === 'visible') void heartbeat()
    }, 45_000)

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void heartbeat()
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return

    if(edgeRoute==='checking'||edgeRoute==='unavailable')return
    if(edgeRoute==='edge'){
      let active=true,busy=false
      const poll=async()=>{
        if(!active||busy||document.hidden)return
        busy=true
        try{
          const r=await createWebEdgePilot().directStatus()
          if(!active)return
          if(r.code==='incoming'&&typeof r.callId==='string'&&typeof r.connectionId==='string'&&typeof r.expiresAt==='number'&&r.expiresAt>Date.now())setIncomingCall({inviteId:r.callId,connectionId:r.connectionId,callerUserId:'',callerDisplayName:'Your Connection',expiresAt:r.expiresAt})
          else setIncomingCall(null)
        }catch{if(active)setIncomingCall(null)}finally{busy=false}
      }
      void poll();const timer=window.setInterval(()=>void poll(),2500)
      return()=>{active=false;window.clearInterval(timer);setIncomingCall(null)}
    }
    let disposed = false
    let liveSocket: Socket | null = null

    const connect = async () => {
      const socketUrl = getSocketUrl()
      if (!socketUrl) {
        console.error('[Meetopia:Signaling] NEXT_PUBLIC_SOCKET_URL is not configured')
        return
      }
      try {
        const response = await fetch('/api/auth/socket-token', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        })

        if (!response.ok) return
        const data = await response.json().catch(() => null)
        if (!data?.token || disposed) return

        liveSocket = io(
          socketUrl,
          {
            transports: ['polling', 'websocket'],
            reconnectionAttempts: 5,
            reconnectionDelay: 1000,
            timeout: 10000,
            auth: { token: data.token },
          }
        )

        setSocket(liveSocket)

        liveSocket.on('incoming-connection-call', (call: IncomingCall) => {
          setStatus(null)
          setIncomingCall(call)
          window.dispatchEvent(new CustomEvent('meetopia-notifications-changed'))

          if (
            typeof window !== 'undefined' &&
            document.hidden &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            new Notification('Meetopia call', {
              body: `${call.callerDisplayName || 'A Connection'} wants to talk.`,
              tag: `meetopia-call-${call.connectionId}`,
            })
          }
        })

        liveSocket.on(
          'connection-message-created',
          (payload: RealtimeMessagePayload) => {
            window.dispatchEvent(
              new CustomEvent('meetopia-connection-message', {
                detail: payload,
              })
            )
            window.dispatchEvent(new CustomEvent('meetopia-notifications-changed'))

            const isOpenThread = pathname === `/connections/${payload.connectionId}`
            if (
              !isOpenThread &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              new Notification(payload.senderDisplayName || 'New Meetopia message', {
                body: payload.message.content.slice(0, 120),
                tag: `meetopia-message-${payload.connectionId}`,
              })
            }
          }
        )

        liveSocket.on(
          'connection-call-resolved',
          ({ inviteId, result }: { inviteId?: string; result?: 'accepted' | 'declined' }) => {
            setIncomingCall(current =>
              current && (!inviteId || current.inviteId === inviteId) ? null : current
            )
            if (result === 'accepted') setStatus('Call answered on another Meetopia screen.')
            if (result === 'declined') setStatus('Call declined.')
          }
        )

        liveSocket.on(
          'connection-call-cancelled',
          ({ inviteId }: { inviteId?: string }) => {
            setIncomingCall(current =>
              current && (!inviteId || current.inviteId === inviteId) ? null : current
            )
            setStatus('That call was cancelled.')
          }
        )

        liveSocket.on(
          'connection-call-expired',
          ({ inviteId }: { inviteId?: string }) => {
            setIncomingCall(current =>
              current && (!inviteId || current.inviteId === inviteId) ? null : current
            )
            setStatus('You missed a Meetopia call.')
            window.dispatchEvent(new CustomEvent('meetopia-notifications-changed'))
          }
        )
      } catch {
        // Realtime is an enhancement. Core navigation and persisted data still work.
      }
    }

    void connect()

    return () => {
      disposed = true
      liveSocket?.removeAllListeners()
      liveSocket?.disconnect()
      setSocket(null)
      setIncomingCall(null)
    }
  }, [enabled, pathname, edgeRoute])

  const accept = () => {
    if (!incomingCall) return
    const { inviteId, connectionId } = incomingCall
    setIncomingCall(null)
    if(edgeRoute==='edge'){router.push('/chat/video?connection='+encodeURIComponent(connectionId)+'&incomingCall='+encodeURIComponent(inviteId)+'&transport=edge');return}
    router.push(
      `/chat/video?connection=${encodeURIComponent(connectionId)}&incomingCall=${encodeURIComponent(inviteId)}`
    )
  }

  const decline = () => {
    if (!incomingCall) return
    if(edgeRoute==='edge'){try{void createWebEdgePilot().directAnswer(incomingCall.inviteId,false).catch(()=>setStatus('Unable to decline call.'))}catch{setStatus('Call unavailable.')}}else socket?.emit('decline-connection-call', { inviteId: incomingCall.inviteId })
    setIncomingCall(null)
    setStatus('Call declined.')
  }

  if (!enabled) return null

  return (
    <>
      {status && (
        <div className="fixed bottom-4 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-gray-950 px-4 py-2 text-sm font-semibold text-white shadow-xl">
          {status}
          <button
            type="button"
            onClick={() => setStatus(null)}
            className="ml-3 text-white/60"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      {incomingCall && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 px-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-lg bg-night-raised p-7 text-center text-white shadow-2xl ring-1 ring-white/10">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand font-display text-3xl text-white">
              {(incomingCall.callerDisplayName || 'M').slice(0, 1).toUpperCase()}
            </div>
            <p className="mt-5 text-sm font-medium text-[#9AA8F2]">
              Incoming call
            </p>
            <h2 className="font-display mt-1 text-4xl">
              {incomingCall.callerDisplayName || 'Your Connection'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-white/60">
              Wants to talk again.
            </p>

            <div className="mt-7 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={decline}
                className="btn-quiet min-h-12 rounded-md border border-white/20 text-white no-underline"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={accept}
                className="btn min-h-12"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
