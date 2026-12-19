import { useCallback, useEffect, useRef, useState } from 'react'
import { MediaStream, RTCPeerConnection } from '@/lib/webrtc'
import { getIceConfiguration } from '@/lib/iceServers'

const LOG = '[Mobile:PeerConnection]'

function isUsable(pc: RTCPeerConnection): boolean {
  return pc.signalingState !== 'closed' && pc.connectionState !== 'closed'
}

export function useMobilePeerConnection(stream: MediaStream | null) {
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const generationRef = useRef(0)

  useEffect(() => {
    streamRef.current = stream
  }, [stream])

  const attachLocalTracks = useCallback((pc: RTCPeerConnection, mediaStream: MediaStream | null) => {
    if (!mediaStream || !isUsable(pc)) return
    const senders = pc.getSenders()
    mediaStream.getTracks().forEach(track => {
      const sender = senders.find(s => s.track?.kind === track.kind)
      if (sender) {
        sender.replaceTrack(track).catch(err => console.error(LOG, 'replaceTrack', err))
      } else {
        try {
          pc.addTrack(track, mediaStream)
        } catch (err) {
          console.error(LOG, 'addTrack', err)
        }
      }
    })
  }, [])

  const createPeerConnection = useCallback(
    (config: RTCConfiguration) => {
      const pc = new RTCPeerConnection(config)
      pcRef.current = pc
      attachLocalTracks(pc, streamRef.current)
      return pc
    },
    [attachLocalTracks],
  )

  const restartConnection = useCallback(() => {
    const generation = ++generationRef.current
    pcRef.current?.close()
    pcRef.current = null
    void getIceConfiguration().then(config => {
      if (generation !== generationRef.current) return
      setPeerConnection(createPeerConnection(config))
    })
  }, [createPeerConnection])

  useEffect(() => {
    restartConnection()
    return () => {
      generationRef.current += 1
      pcRef.current?.close()
      pcRef.current = null
    }
  }, [restartConnection])

  useEffect(() => {
    if (peerConnection && stream) attachLocalTracks(peerConnection, stream)
  }, [peerConnection, stream, attachLocalTracks])

  return { peerConnection, restartConnection }
}
