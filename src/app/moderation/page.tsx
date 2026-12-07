'use client'
import { useState } from 'react'

type Report = { id: string; reporterId: string; reportedUserId: string; reason: string; details: string | null; status: string; createdAt: string; reportedUser: { moderationStatus: string } }
export default function ModerationPage() {
  const [token, setToken] = useState('')
  const [reports, setReports] = useState<Report[]>([])
  const [count, setCount] = useState<number | null>(null)
  const [status, setStatus] = useState('PENDING')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [selected, setSelected] = useState<{ id: string; action: string } | null>(null)
  const load = async (filter = status) => {
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/admin/moderation?status=' + encodeURIComponent(filter), { cache: 'no-store', headers: { Authorization: 'Bearer ' + token } })
      if (!response.ok) throw Error('Could not access moderation queue. Verify your administrator credentials.')
      const data = await response.json()
      setReports(data.reports); setCount(data.pendingCount); setStatus(filter)
    } catch (cause) { setReports([]); setCount(null); setError(cause instanceof Error ? cause.message : 'Could not load reports.') }
    finally { setBusy(false) }
  }
  const decide = async (id: string, next: string) => {
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/admin/moderation', { method: 'PATCH', cache: 'no-store', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status: next }) })
      if (!response.ok) throw Error('Could not save decision.')
      await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save decision.') }
    finally { setBusy(false) }
  }
  const enforce = async () => {
    if (!selected || reason.trim().length < 5) return
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/admin/moderation', { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...selected, reason }) })
      if (!response.ok) throw Error('Could not apply account restriction. Reload and retry.')
      setSelected(null); setReason(''); await load('ALL')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not apply account action.') }
    finally { setBusy(false) }
  }
  return <main className="min-h-screen bg-night p-6 text-white"><div className="mx-auto max-w-4xl space-y-5">
    <h1 className="font-display text-4xl">Safety review queue</h1>
    <p className="text-ink-soft">Authorized moderators only. Never share report details or credentials. A reviewed or dismissed report does not suspend an account.</p>
    <form onSubmit={e => { e.preventDefault(); void load() }} className="flex flex-wrap gap-3"><label className="flex-1 min-w-48">Administrator token<input type="password" value={token} onChange={e => { setToken(e.target.value); setReports([]); setCount(null) }} autoComplete="off" className="field mt-2 w-full" required /></label><button type="submit" disabled={busy || !token} className="btn self-end">Load queue</button><button type="button" disabled={busy} className="btn-quiet self-end" onClick={() => { setToken(''); setReports([]); setCount(null); setError('') }}>Clear</button></form>
    {selected && <form className="space-y-3 rounded-xl border border-line p-4" onSubmit={e => { e.preventDefault(); void enforce() }}><p>Confirm {selected.action} for the account associated with report {selected.id}.</p><label className="block">Moderation reason<textarea className="field mt-2 w-full" required minLength={5} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label><button className="btn" disabled={busy || reason.trim().length < 5}>Confirm account action</button><button type="button" className="btn-quiet" disabled={busy} onClick={() => { setSelected(null); setReason('') }}>Cancel</button></form>}
    {error && <p role="alert" className="text-danger-text">{error}</p>}
    {count !== null && <><p>{count} pending reports · Up to 100 oldest items shown</p><div className="flex flex-wrap gap-2">{['PENDING','REVIEWED','DISMISSED','ALL'].map(filter => <button key={filter} disabled={busy} aria-pressed={status === filter} className="btn-quiet" onClick={() => void load(filter)}>{filter}</button>)}</div>
    {reports.length === 0 && <p>No reports in this view.</p>}
    {reports.map(report => <article key={report.id} className="space-y-3 rounded-xl border border-line bg-night-raised p-5 break-words"><h2 className="text-xl font-semibold">{report.reason}</h2><p>{report.status} · Account: {report.reportedUser.moderationStatus} · {new Date(report.createdAt).toLocaleString()}</p><p className="text-sm text-ink-soft">Report: {report.id}<br/>Reporter: {report.reporterId}<br/>Reported account: {report.reportedUserId}</p><p className="whitespace-pre-wrap">{report.details || 'No additional details.'}</p><div className="flex flex-wrap gap-2">{['REVIEWED','DISMISSED','PENDING'].filter(next => next !== report.status).map(next => <button key={next} disabled={busy} className="btn-quiet" onClick={() => void decide(report.id,next)}>{next === 'PENDING' ? 'Reopen' : next === 'REVIEWED' ? 'Mark reviewed' : 'Dismiss'}</button>)}</div><div className="flex flex-wrap gap-2">{['SUSPENDED','BANNED','ACTIVE'].filter(action => action !== report.reportedUser.moderationStatus).map(action => <button key={action} className="btn-quiet" disabled={busy || selected !== null} onClick={() => { setSelected({ id: report.id, action }); setReason('') }}>{action === 'ACTIVE' ? 'Reinstate' : action === 'BANNED' ? 'Ban account' : 'Suspend account'}</button>)}</div></article>)}</>}
  </div></main>
}
