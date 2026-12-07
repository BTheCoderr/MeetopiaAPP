'use client'

import { useCallback, useEffect, useState } from 'react'
import { ENCORE_OPTIONS, type EncoreChoice, type EncoreView } from '@/lib/encore'

const urlFor = (connectionId: string) => `/api/connections/${encodeURIComponent(connectionId)}/encore`

export default function EncoreCard({ connectionId }: { connectionId: string }) {
  const [data, setData] = useState<EncoreView | null>(null)
  const [selected, setSelected] = useState<EncoreChoice | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(urlFor(connectionId), { credentials: 'same-origin', cache: 'no-store' })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Could not load Encore')
      const view = payload as EncoreView
      setData(view); setSelected(view.mine); setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load Encore.')
    }
  }, [connectionId])

  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    if (data?.status !== 'waiting') return
    const interval = window.setInterval(() => { void refresh() }, 15000)
    return () => window.clearInterval(interval)
  }, [data?.status, refresh])

  async function share() {
    if (!selected || working) return
    setWorking(true); setError(null)
    try {
      const response = await fetch(urlFor(connectionId), {
        method: 'PUT', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choice: selected, share: true }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Could not share Encore')
      setData(payload)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not share Encore') }
    finally { setWorking(false) }
  }

  async function withdraw() {
    if (working) return
    setWorking(true); setError(null)
    try {
      const response = await fetch(urlFor(connectionId), { method: 'DELETE', credentials: 'same-origin' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Could not withdraw Encore')
      setData(payload); setSelected(null)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not withdraw Encore') }
    finally { setWorking(false) }
  }

  const labelFor = (id: string) => ENCORE_OPTIONS.find(x => x.id === id)?.label || id

  return <section aria-label="Plan your Encore" className="border-b border-line bg-night px-5 py-8 text-white sm:px-8">
    <p className="text-sm font-medium text-white/70">Encore</p>
    <h2 className="font-display mt-1 text-3xl">Where should your vibe go next?</h2>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">Choose a follow-up idea you would actually enjoy. Your choices only appear on a shared Spark Card if you both agree to share.</p>
    <div className="mt-5 flex flex-wrap gap-2">
      {ENCORE_OPTIONS.map(option => <button type="button" key={option.id} aria-pressed={selected === option.id} onClick={() => setSelected(option.id)} className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition ${selected === option.id ? 'border-brand bg-brand text-white' : 'border-white/20 bg-white/5 hover:bg-white/10'}`}>{selected === option.id ? '✓ ' : '+ '}{option.label}</button>)}
    </div>
    <div className="mt-5 flex flex-wrap gap-3">
      <button type="button" disabled={!selected || working} onClick={() => void share()} className="btn disabled:opacity-40">{working ? 'Saving…' : 'Share my Encore idea'}</button>
      {data?.mine && <button type="button" disabled={working} onClick={() => void withdraw()} className="btn-quiet border-white/25 bg-transparent text-white">Withdraw my idea</button>}
      <button type="button" onClick={() => void refresh()} className="btn-quiet border-white/25 bg-transparent text-white">Refresh</button>
    </div>
    {data?.status === 'waiting' && <p className="mt-4 text-sm text-white/75">Your idea is saved. Only your Connection can unlock the shared Spark Card by choosing to share their own idea.</p>}
    {data?.card && <div className="mt-6 max-w-xl rounded-lg border border-white/15 bg-night-raised p-6">
      <p className="text-sm font-medium text-white/70">Spark Card</p>
      <h3 className="font-display mt-2 text-3xl">{data.card.sameIdea ? 'Same idea. Same wavelength.' : 'Two ideas. One connection.'}</h3>
      <p className="mt-4 text-sm">You: <strong>{labelFor(data.card.mine)}</strong></p>
      <p className="mt-2 text-sm">Them: <strong>{labelFor(data.card.theirs)}</strong></p>
      <p className="mt-5 text-sm text-white/65">Shared by choice. No private Vibe Room answers or recordings saved.</p>
    </div>}
    {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
  </section>
}
