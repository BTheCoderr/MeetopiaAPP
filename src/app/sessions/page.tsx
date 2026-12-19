'use client'
import Link from 'next/link'
import { VIBE_THEMES } from '@/lib/vibeThemes'

const FIELD: Record<string, string> = {
  'music-memories': 'bg-[#3A2C55]',
  'weekend-adventures': 'bg-[#2C4034]',
  'curious-minds': 'bg-[#243352]',
}

export default function VibeSessionsPage() {
  return <main className="min-h-screen bg-night px-5 py-10 text-white">
    <div className="mx-auto max-w-3xl">
      <Link href="/" className="font-display text-lg tracking-[-0.03em]"><span className="text-signal">Meet</span>opia</Link>
      <h1 className="font-display mt-12 text-5xl tracking-[-0.03em] sm:text-6xl">Choose a Vibe Session.</h1>
      <p className="mt-5 max-w-xl text-base leading-7 text-white/70">Join a theme that means something to you. Meet another available adult who chose the same theme, approve the introduction together, then talk.</p>
      <ul className="mt-10 divide-y divide-white/10 border-y border-white/10">
        {VIBE_THEMES.map(theme => (
          <li key={theme.id}>
            <Link href={`/chat/video?themeId=${encodeURIComponent(theme.id)}`} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-4 py-5">
              <span className={`flex h-16 w-16 items-center justify-center rounded-lg text-3xl text-white ${FIELD[theme.id]}`} aria-hidden="true">{theme.icon}</span>
              <span>
                <span className="font-display block text-2xl tracking-[-0.02em]">{theme.title}</span>
                <span className="mt-1 block text-sm text-white/65">{theme.tagline}</span>
              </span>
              <span className="text-sm text-white/70">Join</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm leading-6 text-white/55">Both accept before video. Work through The Spark, The Curveball and The Real Talk, then build a shared adventure in The Bridge. Either person can revise the proposal; both must approve the same version before a mutual Vibe can save it.</p>
    </div>
  </main>
}
