'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CHEMISTRY_INTENTS, CHEMISTRY_STYLES, CHEMISTRY_INTERESTS,
  INTENT_LABELS, STYLE_LABELS, INTEREST_LABELS,
  type ChemistryIntent, type ChemistryStyle, type ChemistryInterest,
  type ChemistryPassport,
} from '@/lib/chemistryPassport'

export default function ChemistryPassportPage() {
  const router = useRouter()
  const [intent, setIntent] = useState<ChemistryIntent | null>(null)
  const [style, setStyle] = useState<ChemistryStyle | null>(null)
  const [interests, setInterests] = useState<ChemistryInterest[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void fetch('/api/chemistry/passport', { credentials: 'same-origin', cache: 'no-store' }).then(async res => {
      if (res.status === 401) { router.replace('/auth/signin?next=/chemistry/passport'); return }
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not load Passport')
      if (!body.adultConfirmed) { router.replace('/start'); return }
      if (!active || !body.passport) return
      const p = body.passport as ChemistryPassport
      setIntent(p.intent); setStyle(p.style); setInterests(p.interests)
    }).catch(err => { if (active) setError(err instanceof Error ? err.message : 'Could not load Passport.') }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [router])

  function toggleInterest(value: ChemistryInterest) {
    setInterests(current => current.includes(value) ? current.filter(x => x !== value) : current.length < 5 ? [...current, value] : current)
  }

  async function save() {
    if (!intent || !style || interests.length < 2 || saving) return
    setSaving(true); setError(null)
    try {
      const res = await fetch('/api/chemistry/passport', {
        method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent, style, interests }),
      })
      const data = await res.json()
      if (!res.ok || !data.complete) throw new Error(data.error || 'Could not save Passport')
      router.push('/sessions')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your Passport.')
    } finally { setSaving(false) }
  }

  return <main className="min-h-screen bg-night px-5 py-12 text-white">
    <div className="mx-auto max-w-xl">
      <Link href="/start" className="text-sm text-white/70">Back</Link>
      <div className="mt-8">
        <h1 className="font-display text-5xl tracking-[-0.03em]">Your Chemistry Passport</h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/70">Before a video introduction, both people see shared interests and choose whether to connect.</p>
        {loading ? <p className="mt-8">Loading…</p> : <>
          <h2 className="mt-9 text-sm text-white/60">Intention</h2>
          <div className="mt-3 grid gap-2">{CHEMISTRY_INTENTS.map(value => <button key={value} type="button" aria-pressed={intent === value} onClick={() => setIntent(value)} className={`min-h-12 border px-4 py-3 text-left font-medium ${intent === value ? 'border-brand bg-brand/20' : 'border-white/15'}`}>{INTENT_LABELS[value]}</button>)}</div>
          <h2 className="mt-9 text-sm text-white/60">Conversation style</h2>
          <div className="mt-3 grid gap-2">{CHEMISTRY_STYLES.map(value => <button key={value} type="button" aria-pressed={style === value} onClick={() => setStyle(value)} className={`min-h-12 border px-4 py-3 text-left font-medium ${style === value ? 'border-brand bg-brand/20' : 'border-white/15'}`}>{STYLE_LABELS[value]}</button>)}</div>
          <h2 className="mt-9 text-sm text-white/60">Pick 2–5 interests</h2>
          <div className="mt-3 flex flex-wrap gap-2">{CHEMISTRY_INTERESTS.map(value => <button key={value} type="button" aria-pressed={interests.includes(value)} onClick={() => toggleInterest(value)} className={`min-h-11 border px-4 py-2 text-sm font-medium ${interests.includes(value) ? 'border-brand bg-brand/25' : 'border-white/15'}`}>{INTEREST_LABELS[value]}</button>)}</div>
          <p className="mt-4 text-xs text-white/50">{interests.length}/5 selected. No fabricated compatibility scores.</p>
          {error && <p role="alert" className="mt-5 text-red-300">{error}</p>}
          <button type="button" disabled={!intent || !style || interests.length < 2 || saving} onClick={() => void save()} className="btn mt-9 w-full">{saving ? 'Saving…' : 'Save Passport and continue'}</button>
        </>}
      </div>
    </div>
  </main>
}
