const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.ekiga.net' },
  { urls: 'stun:stun.ideasip.com' },
  { urls: 'stun:stun.schlund.de' },
  { urls: 'stun:stun.stunprotocol.org:3478' },
  { urls: 'stun:stun.voiparound.com' },
  { urls: 'stun:stun.voipbuster.com' },
  { urls: 'stun:stun.voipstunt.com' },
];

// Credentials are fetched per peer connection, never from public build variables.
export async function getIceConfiguration(relayOnly = false): Promise<RTCConfiguration> {
  try {
    const response = await fetch('/api/auth/turn', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (response.ok) {
      const data = await response.json()
      if (Array.isArray(data.iceServers) && data.iceServers.length) return relayOnly ? { iceServers: data.iceServers, iceTransportPolicy: 'relay', iceCandidatePoolSize: 0 } : { iceServers: [...STUN_SERVERS.slice(0, 2), ...data.iceServers], iceCandidatePoolSize: 0 }
    }
  } catch { /* Direct connectivity is still possible without relay. */ }
  if (relayOnly) throw new Error('Authenticated TURN relay unavailable.')
  return { iceServers: STUN_SERVERS.slice(0, 2), iceCandidatePoolSize: 0 }
}
