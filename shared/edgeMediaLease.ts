// Shared web/native safety primitive. No platform-specific dependencies.
export type MediaTrack = { stop(): void }
export type MediaStreamLike = { getTracks(): MediaTrack[] }
export type PeerLike = { close(): void }
export type LeaseClock = { now(): number; set(callback: () => void, ms: number): unknown; clear(handle: unknown): void }
const defaultClock: LeaseClock = { now: () => Date.now(), set: (fn, ms) => setTimeout(fn, ms), clear: handle => clearTimeout(handle as ReturnType<typeof setTimeout>) }

export function createMediaLeaseWatchdog(options: {
  getPeer: () => PeerLike | null
  getStreams: () => (MediaStreamLike | null)[]
  closeSignaling: () => void
  onTerminated: (reason: string) => void
  clock?: LeaseClock
}) {
  const clock = options.clock ?? defaultClock
  let deadline = 0, stopped = false, consented = false, timer: unknown
  function terminate(reason: string) {
    if (stopped) return
    stopped = true; consented = false; deadline = 0
    if (timer !== undefined) clock.clear(timer)
    try { options.getPeer()?.close() } catch { /* continue cleanup */ }
    try {
      for (const stream of options.getStreams()) {
        try { for (const track of stream?.getTracks() ?? []) { try { track.stop() } catch { /* stop remaining tracks */ } } } catch { /* next stream */ }
      }
    } catch { /* close transport even if media accessor failed */ }
    try { options.closeSignaling() } catch { /* terminate UI anyway */ }
    options.onTerminated(reason)
  }
  function check() {
    if (stopped) return false
    if (deadline <= clock.now()) { terminate('authorization-expired'); return false }
    return true
  }
  function schedule() {
    if (timer !== undefined) clock.clear(timer)
    timer = clock.set(() => { if (check()) schedule() }, Math.max(0, deadline - clock.now()))
  }
  function receive(event: unknown) {
    if (stopped || !event || typeof event !== 'object') return
    const m = event as { type?: unknown; validForMs?: unknown }
    if (m.type === 'account-restricted' || m.type === 'peer-left') { terminate(String(m.type)); return }
    if (m.type === 'authorization-lease') {
      // Never trust a duration beyond the server's bounded lease window.
      if (typeof m.validForMs !== 'number' || !Number.isFinite(m.validForMs) || m.validForMs <= 0 || m.validForMs > 15000) { terminate('invalid-lease'); return }
      // Conservative margin for network delivery and scheduling jitter.
      deadline = clock.now() + Math.max(0, m.validForMs - 750)
      if (check()) schedule()
    }
    if (m.type === 'consented') { if (check()) consented = true }
  }
  return {
    receive,
    canUseMedia: () => consented && check(),
    onTransportClosed: () => terminate('signaling-closed'),
    onForeground: () => { if (!stopped && deadline > 0) check() },
    dispose: () => terminate('disposed'),
  }
}
