'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import Logo from '@/components/Logo'

export default function EmailAuthPage() {
  const [purpose,setPurpose] = useState<'signin'|'verify'>('signin')
  const [token,setToken] = useState('')
  const [email,setEmail] = useState('')
  const [code,setCode] = useState('')
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [ready,setReady] = useState(false)
  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const raw = fragment.get('token') || ''
    setToken(/^[a-f0-9]{64}$/.test(raw) ? raw : '')
    setPurpose(fragment.get('purpose') === 'verify' || new URLSearchParams(window.location.search).get('mode') === 'verify' ? 'verify' : 'signin')
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    setReady(true)
  }, [])
  async function submit(action: 'request'|'redeem') {
    if (busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      const res = await fetch('/api/auth/email/' + action, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ purpose, email, ...(action === 'redeem' ? token ? { token } : { code } : {}) }) })
      const data = await res.json()
      if (!res.ok) throw Error(data.error || 'Could not continue.')
      if (action === 'redeem' || data.verified) { window.location.assign('/start'); return }
      setMessage(data.message)
    } catch(cause) { setError(cause instanceof Error ? cause.message : 'Could not continue.') }
    finally { setBusy(false) }
  }
  return <main className="flex min-h-screen items-center justify-center bg-paper px-5 py-12 text-ink"><div className="w-full max-w-md space-y-5">
    <Logo stacked/><h1 className="font-display text-center text-4xl">{purpose === 'verify' ? 'Verify your email' : 'Sign in by email'}</h1>
    <p className="text-sm text-ink-soft">{purpose === 'verify' ? 'Use the email linked to this signed-in account. Enter the code here or open the link in this browser.' : 'Already verified your Meetopia email? Request a one-time sign-in link or code. Otherwise sign in with your password first.'}</p>
    {ready && (token ? <><p>Confirm to use this one-time link. Nothing happens until you continue.</p><button className="btn w-full" disabled={busy} onClick={() => void submit('redeem')}>Confirm {purpose === 'verify' ? 'email verification' : 'sign-in'}</button></> : <form className="space-y-4" onSubmit={e=>{e.preventDefault();void submit('request')}}>
      {purpose === 'signin' && <label className="block text-sm">Email address<input className="field mt-2" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} /></label>}
      <button className="btn w-full" type="submit" disabled={busy}>Send email link and code</button>
      <label className="block text-sm">Six-digit code<input className="field mt-2" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} /></label>
      <button className="btn-quiet w-full" type="button" disabled={busy || code.length!==6 || (purpose==='signin'&&!email)} onClick={()=>void submit('redeem')}>Confirm code</button>
    </form>)}
    {message && <p role="status" className="text-sm">{message}</p>}{error && <p role="alert" className="text-sm text-danger-text">{error}</p>}
    <div className="flex flex-col gap-3 text-center text-sm"><Link href="/auth/signin">Use password instead</Link>{purpose==='verify' ? <Link href="/start">Continue for now</Link> : <Link href="/auth/email?mode=verify" onClick={()=>{setPurpose('verify');setToken('');setCode('');setMessage('');setError('')}}>Verify an email while signed in</Link>}</div>
  </div></main>
}
