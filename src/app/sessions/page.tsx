'use client'
import Link from 'next/link'
import MainLayout from '@/components/Layout/MainLayout'
import { VIBE_THEMES } from '@/lib/vibeThemes'

const FIELD: Record<string, string> = {
  'music-memories': 'bg-[#3A2C55]',
  'weekend-adventures': 'bg-[#2C4034]',
  'curious-minds': 'bg-[#243352]',
}

export default function VibeSessionsPage() {
  return <MainLayout><section className="bg-night px-5 py-10 text-white">
    <div className="mx-auto max-w-3xl">
      <p className="text-sm font-semibold text-signal">Live video · In your browser</p>
      <h1 className="font-display mt-12 text-5xl tracking-[-0.03em] sm:text-6xl">Choose a Vibe Session.</h1>
      <p className="mt-5 max-w-xl text-base leading-7 text-white/70">No download needed. Join a theme that means something to you. Meet another available adult who chose the same theme, approve the introduction together, then talk.</p>
      <ul className="mt-8 space-y-4">
        {VIBE_THEMES.map(theme => (
          <li key={theme.id}>
            <Link href={process.env.NEXT_PUBLIC_MEETOPIA_EDGE_ENABLED==='true'?`/edge-pilot?themeId=${encodeURIComponent(theme.id)}`:`/chat/video?themeId=${encodeURIComponent(theme.id)}`} className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-4 rounded-2xl border border-line bg-night-raised p-4 transition-colors hover:border-brand sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:p-5">
              <span className={`flex h-16 w-16 items-center justify-center rounded-lg text-3xl text-white ${FIELD[theme.id]}`} aria-hidden="true">{theme.icon}</span>
              <span>
                <span className="font-display block text-2xl tracking-[-0.02em]">{theme.title}</span>
                <span className="mt-1 block text-sm text-white/65">{theme.tagline}</span>
              </span>
              <span className="col-span-2 rounded-lg bg-brand px-4 py-3 text-center text-sm font-semibold text-white sm:col-span-1">Join session</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm leading-6 text-white/55">Both accept before video. Work through The Spark, The Curveball and The Real Talk, then build a shared adventure in The Bridge. Either person can revise the proposal; both must approve the same version before a mutual Vibe can save it.</p>
    </div>
  </section></MainLayout>
}
