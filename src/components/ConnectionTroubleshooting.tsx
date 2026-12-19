'use client'
import { useEffect, useRef } from 'react'
import Link from 'next/link'

interface ConnectionTroubleshootingProps { isOpen: boolean; onClose: () => void; isDarkTheme?: boolean }
const sections = [
  ['Camera and microphone', 'Allow camera and microphone in your browser site permissions. Close other camera apps and reload after changing permissions.'],
  ['Waiting for an introduction', 'Both people must accept before video. Another available adult must choose the same theme and have a compatible Chemistry Passport. Waiting is not necessarily a network error.'],
  ['Video freezes or disconnects', 'Check your connection and close bandwidth-heavy apps. Try another trusted Wi-Fi or cellular network, then leave and rejoin if needed.'],
  ['Restricted networks', 'Some networks block direct video connections. A TURN relay may be needed, and relay connectivity is not guaranteed. Try another trusted network; do not disable security protections.'],
  ['Still need help?', 'Try an updated browser with camera access. Contact support with your browser, device, approximate time and error message. Never send passwords, private messages or recordings.'],
]
export default function ConnectionTroubleshooting({ isOpen, onClose }: ConnectionTroubleshootingProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!node) return
    if (isOpen && !node.open) node.showModal()
    else if (!isOpen && node.open) node.close()
  }, [isOpen])
  return <dialog ref={dialog} aria-labelledby="connection-help-title" onCancel={event => { event.preventDefault(); onClose() }} className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[85dvh] overflow-hidden rounded-2xl border border-line bg-night-raised p-0 text-white shadow-2xl backdrop:bg-black/75">
    <div className="flex max-h-[85dvh] min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line p-5">
        <h2 id="connection-help-title" className="font-display text-2xl">Connection help</h2>
        <button type="button" onClick={onClose} aria-label="Close connection help" className="h-11 w-11 shrink-0 rounded-full hover:bg-white/10">×</button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5">
        {sections.map(([title, copy]) => <section key={title}><h3 className="mb-2 font-semibold text-signal">{title}</h3><p className="text-sm leading-6 text-ink-soft">{copy}</p></section>)}
        <Link href="/support" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-signal underline">Meetopia support (opens a new tab)</Link>
      </div>
      <footer className="shrink-0 border-t border-line p-4"><button type="button" className="btn w-full" onClick={onClose}>Got it</button></footer>
    </div>
  </dialog>
}
