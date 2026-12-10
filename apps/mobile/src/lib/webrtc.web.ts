import { type ReactNode } from 'react'

/** Browser preview stand-in. Live video stays on the native app. */
export class MediaStream {
  toURL() { return '' }
  getTracks() { return [] as { enabled: boolean; stop: () => void }[] }
  getAudioTracks() { return this.getTracks() }
  getVideoTracks() { return this.getTracks() }
  release() {}
}

export class RTCIceCandidate {
  init?: unknown
  constructor(init?: unknown) { this.init = init }
}

export class RTCSessionDescription {
  constructor(public init?: unknown) {}
  toJSON() { return this.init }
}

export class RTCPeerConnection {
  onicecandidate: ((event: { candidate: null }) => void) | null = null
  ontrack: ((event: { streams: MediaStream[] }) => void) | null = null
  onconnectionstatechange: (() => void) | null = null
  connectionState = 'new'
  constructor(_config?: unknown) {}
  addEventListener() {}
  removeEventListener() {}
  close() {}
  addTrack() {}
  getSenders() { return [] }
  createOffer() { return Promise.resolve({}) }
  createAnswer() { return Promise.resolve({}) }
  setLocalDescription() { return Promise.resolve() }
  setRemoteDescription() { return Promise.resolve() }
  addIceCandidate() { return Promise.resolve() }
}

export function RTCView(_props: { streamURL?: string; style?: unknown; objectFit?: string; mirror?: boolean; zOrder?: number; children?: ReactNode }) {
  return null
}

export const mediaDevices = {
  getUserMedia() {
    return Promise.reject(new Error('Camera and microphone are available in the iOS app.'))
  },
  enumerateDevices() {
    return Promise.resolve([])
  },
}
