'use client'

import { useState } from 'react'
import Link from 'next/link'
import MainLayout from '@/components/Layout/MainLayout'
import CommunityGuidelines from '@/components/CommunityGuidelines'
import { VIBE_THEMES } from '@/lib/vibeThemes'

const stories = [
  { title: 'Find common ground.', copy: 'A few interests and your intentions form your Chemistry Passport.', number: '01' },
  { title: 'Make the first move together.', copy: 'See why you were introduced, then both decide whether to meet on video.', number: '02' },
  { title: 'Create a little magic.', copy: 'Four conversation rounds lead to The Bridge, where you build an adventure together.', number: '03' },
  { title: 'Keep the feeling.', copy: 'Save a Connection and your shared adventure only when the Vibe is mutual.', number: '04' },
]

const art = ['record', 'adventure', 'curiosity']

export default function Home() {
  const [showGuidelines, setShowGuidelines] = useState(false)
  return (
    <MainLayout editorial>
      <div className="meet-editorial">
        <section className="meet-hero" aria-labelledby="meet-hero-title">
          <div className="meet-hero-art">
            <svg viewBox="0 0 560 520" className="meet-portrait-art" role="img" aria-label="Illustrated people connected by a playful looping line">
              <defs>
                <clipPath id="portrait-a"><circle cx="352" cy="154" r="124"/></clipPath>
                <clipPath id="portrait-b"><circle cx="168" cy="366" r="121"/></clipPath>
              </defs>
              <path d="M42 12 C6 125 148 118 192 118 S299 139 285 220 C265 294 78 220 69 325 S192 474 282 421 S353 306 434 351 S511 445 491 503" fill="none" stroke="#33273d" strokeWidth="2.5" strokeLinecap="round"/>
              <circle cx="352" cy="154" r="124" fill="#ded2fb"/>
              <g clipPath="url(#portrait-a)">
                <path d="M220 288 Q241 220 308 211 L383 211 Q458 230 484 288" fill="#8170b7"/>
                <path d="M319 193 L319 225 Q347 251 376 225 L376 188" fill="#9b593f"/>
                <ellipse cx="350" cy="144" rx="58" ry="76" fill="#b87455"/>
                <path d="M293 143 Q267 95 296 67 Q312 40 365 56 Q422 57 415 125 L402 147 L391 111 Q354 120 316 93 L305 144 Z" fill="#302536"/>
                <path d="M311 145 Q325 136 336 144 M362 145 Q376 136 387 144" fill="none" stroke="#332338" strokeWidth="4" strokeLinecap="round"/>
                <path d="M331 175 Q351 195 376 173" fill="none" stroke="#fff1dc" strokeWidth="5" strokeLinecap="round"/>
                <path d="M277 259 L293 286 M306 245 L325 286 M399 244 L382 286 M433 259 L417 286" stroke="#b3a3e1" strokeWidth="4"/>
              </g>
              <circle cx="168" cy="366" r="121" fill="#f5c9af"/>
              <g clipPath="url(#portrait-b)">
                <path d="M82 448 Q47 364 89 291 Q120 246 173 262 Q250 266 248 354 L251 455" fill="#332b42"/>
                <path d="M46 489 Q62 429 124 413 L203 413 Q275 433 294 489" fill="#bf9fe8"/>
                <path d="M142 390 L142 421 Q166 443 193 420 L193 389" fill="#bc795c"/>
                <ellipse cx="166" cy="343" rx="54" ry="72" fill="#d79b78"/>
                <path d="M110 339 Q91 285 139 271 Q188 250 219 290 Q231 313 225 347 L207 325 Q187 302 169 293 Q154 323 110 339" fill="#332b42"/>
                <path d="M126 343 Q137 335 149 343 M180 343 Q193 335 204 343" fill="none" stroke="#493344" strokeWidth="3.5" strokeLinecap="round"/>
                <path d="M150 374 Q168 390 187 372" fill="none" stroke="#fff1dc" strokeWidth="4.5" strokeLinecap="round"/>
                <circle cx="218" cy="370" r="7" fill="none" stroke="#f9dc91" strokeWidth="3"/>
              </g>
              <g fill="none" stroke="#352741" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M131 174 C107 149 92 174 113 192 L145 211 L160 179 C172 150 145 143 131 174 Z"/>
                <path d="M424 293 L436 276 M446 303 L466 295 M443 324 L462 335"/>
                <path d="M294 453 L301 470 M281 470 L267 482 M311 482 L322 495"/>
                <path d="M58 247 L66 263 M49 264 L33 270 M75 277 L86 285"/>
              </g>
              <circle cx="478" cy="111" r="7" fill="#c37a4e"/>
              <circle cx="57" cy="409" r="5" fill="#8f71c9"/>
            </svg>
            <div className="meet-art-note"><span>✳</span> Good things begin with a conversation.</div>
          </div>
          <div className="meet-hero-copy">
            <p className="meet-kicker"><span /> A little less swiping. A lot more feeling.</p>
            <h1 id="meet-hero-title">Talk first.<br/>Vibe <em>after.</em></h1>
            <p className="meet-intro">Find someone on your wavelength. Choose an experience, meet by mutual consent, and make something worth remembering together.</p>
            <div className="meet-actions">
              <Link className="meet-primary" href="/start">Start on the web <span aria-hidden>↗</span></Link>
              <Link className="meet-secondary" href="/auth/signin">Sign in</Link>
            </div>
            <p className="mt-3 text-sm leading-6 text-[#5a4c61]">Meet, video chat and build Connections right in your browser. No app download required.</p>
            <p className="meet-trust">18+ · Both agree before video · No simulated members</p>
          </div>
        </section>

        <section className="meet-themes" id="experiences">
          <div className="meet-section-heading"><div><p className="meet-kicker">Pick your kind of conversation</p><h2>More than a first hello.</h2></div><Link href="/sessions" className="meet-secondary">See all sessions ↗</Link></div>
          <div className="meet-theme-grid">
            {VIBE_THEMES.map((theme, i) => <Link href="/sessions" className={'meet-theme meet-theme-' + art[i]} key={theme.id}>
              <div className="meet-theme-art" aria-hidden="true"><i/><i/><i/><span>{theme.icon}</span></div>
              <div><h3>{theme.title}</h3><p>{theme.tagline}</p></div><span className="meet-theme-arrow" aria-hidden>↗</span>
            </Link>)}
          </div>
        </section>

        <section className="meet-process" id="how-it-works">
          <div><p className="meet-kicker">The Meetopia experience</p><h2>Start with chemistry.<br/>Leave with a story.</h2><p className="meet-intro">The Bridge is your chance to create a shared adventure, not just exchange another message.</p></div>
          <ol>{stories.map(story => <li key={story.number}><span>{story.number}</span><div><h3>{story.title}</h3><p>{story.copy}</p></div></li>)}</ol>
        </section>

        <section className="meet-closing"><div><h2>On your terms. Always.</h2><p>Decline privately, leave at any time, report or block. A Connection only exists when both people choose it.</p></div><button className="meet-secondary" onClick={() => setShowGuidelines(true)} type="button">Community guidelines</button></section>
      </div>
      <CommunityGuidelines isOpen={showGuidelines} onAccept={() => setShowGuidelines(false)} onClose={() => setShowGuidelines(false)} />
    </MainLayout>
  )
}
