'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import MainLayout from '@/components/Layout/MainLayout'
import CommunityGuidelines from '@/components/CommunityGuidelines'
import { VIBE_THEMES } from '@/lib/vibeThemes'

const STEPS = [
  {
    title: 'Start with common ground',
    body: 'A Chemistry Passport holds a few interests and what you are looking for. Introductions come from that, not from a random queue.',
  },
  {
    title: 'Both say yes before video',
    body: 'You both see why you were introduced. Video starts only after both of you accept, and either of you can decline privately.',
  },
  {
    title: 'Do something together',
    body: 'Four interactive rounds lead to The Bridge: you each contribute to a shared adventure and approve the same idea together.',
  },
  {
    title: 'Keep it only if it is mutual',
    body: 'A Connection, and anything you made together, is saved only when you both choose it.',
  },
]

const THEME_FIELD: Record<string, string> = {
  'music-memories': 'bg-[#3A2C55]',
  'weekend-adventures': 'bg-[#2C4034]',
  'curious-minds': 'bg-[#243352]',
}

export default function Home() {
  const [showGuidelines, setShowGuidelines] = useState(false)

  return (
    <MainLayout>
      <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 sm:py-16">
        <section className="grid items-end gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
          <div>
            <p className="text-sm text-ink-soft">Adults 18+. Both people agree before the camera turns on.</p>
            <h1 className="font-display mt-4 max-w-xl text-[3.1rem] leading-[0.95] tracking-[-0.03em] text-ink sm:text-7xl">
              Talk first.<br />Vibe after.
            </h1>
            <p className="mt-6 max-w-md text-lg leading-7 text-ink-soft">
              Build a Chemistry Passport, choose a themed Vibe Session and create something together in The Bridge. Both people accept before video.
            </p>
            <div className="mt-8 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
              <Link href="/start" className="btn">Create your Chemistry Passport</Link>
              <Link href="/sessions" className="btn-quiet">Explore Vibe Sessions</Link>
            </div>
          </div>

          <ol className="divide-y divide-line border-y border-line" aria-label="Vibe Sessions">
            {VIBE_THEMES.map((theme, index) => (
              <li key={theme.id}>
                <Link href={`/sessions`} className="group grid grid-cols-[auto_1fr] items-center gap-4 py-4">
                  <span className={`flex h-14 w-14 items-center justify-center rounded-lg text-2xl text-white ${THEME_FIELD[theme.id]}`} aria-hidden="true">{theme.icon}</span>
                  <span>
                    <span className="block text-xs text-mist">0{index + 1}</span>
                    <span className="font-display block text-2xl tracking-[-0.02em] text-ink">{theme.title}</span>
                    <span className="mt-1 block text-sm text-ink-soft">{theme.tagline}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-16 border-t border-line pt-10 sm:mt-24">
          <h2 className="font-display text-3xl tracking-[-0.02em] sm:text-4xl">How an introduction works</h2>
          <ol className="mt-8 divide-y divide-line">
            {STEPS.map((step, index) => (
              <li key={step.title} className="grid gap-2 py-6 sm:grid-cols-[4rem_1fr] sm:gap-8">
                <span className="font-display text-2xl text-signal">0{index + 1}</span>
                <div>
                  <h3 className="text-lg font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1 max-w-2xl text-base leading-7 text-ink-soft">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-8 grid gap-10 border-t border-line py-10 md:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl tracking-[-0.02em]">You stay in control</h2>
            <p className="mt-3 max-w-md text-ink-soft">
              Confirm you are 18, set a Passport, and accept or decline each introduction. Nothing starts without both of you.
            </p>
          </div>
          <div className="text-ink-soft">
            <p>In the Vibe Room you move through Spark Cards at your own pace, send a Vibe only if you mean it, and can report, block, or leave at any time.</p>
            <button type="button" onClick={() => setShowGuidelines(true)} className="btn-quiet mt-2 px-0">
              Community guidelines
            </button>
          </div>
        </section>
      </div>

      <CommunityGuidelines
        isOpen={showGuidelines}
        onAccept={() => setShowGuidelines(false)}
        onClose={() => setShowGuidelines(false)}
      />
    </MainLayout>
  )
}
