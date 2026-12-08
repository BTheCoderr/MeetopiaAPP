'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import MainLayout from '@/components/Layout/MainLayout'

interface Account {
  id: string
  email: string
  username: string
  displayName: string | null
}

const card = 'rounded-lg border border-white/10 bg-night-raised p-5 sm:p-6'
const input =
  'field mt-1 block'

export default function AccountPage() {
  const router = useRouter()
  const [account, setAccount] = useState<Account | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/auth/profile')
      .then(async res => {
        if (res.status === 401) { router.replace('/auth/signin?next=/profile'); return }
        if (!res.ok) throw new Error('Could not load your account.')
        const data = await res.json()
        if (!active) return
        setAccount(data)
        setDisplayName(data.displayName || data.username || '')
      })
      .catch(error => active && setLoadError(error instanceof Error ? error.message : 'Could not load your account.'))
    return () => { active = false }
  }, [router])

  const saveName = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaveState('saving')
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName }),
      })
      setSaveState(res.ok ? 'saved' : 'error')
    } catch {
      setSaveState('error')
    }
  }

  const signOut = async () => {
    await fetch('/api/auth/signout', { method: 'POST' }).catch(() => undefined)
    router.replace('/auth/signin')
  }

  const deleteAccount = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!password || confirmation.trim() !== 'DELETE') return
    setDeleting(true)
    setDeleteError(null)
    try {
      const res = await fetch('/api/auth/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not delete the account.')
      router.replace('/?accountDeleted=1')
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not delete the account.')
      setDeleting(false)
    }
  }

  return (
    <MainLayout>
      <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 sm:py-12">
        <div>
          <p className="text-sm text-signal">Account</p>
          <h1 className="font-display mt-2 text-4xl tracking-[-0.03em]">Your Meetopia account</h1>
          {account && <p className="mt-2 text-sm text-white/60">Signed in as {account.username} · {account.email}</p>}
        </div>

        {loadError && <p role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-300">{loadError}</p>}

        <form onSubmit={saveName} className={card}>
          <h2 className="font-display text-xl">Display name</h2>
          <p className="mt-1 text-sm text-white/60">Shown to people you are introduced to and to your Connections.</p>
          <label htmlFor="displayName" className="sr-only">Display name</label>
          <input id="displayName" className={input} value={displayName} maxLength={60} onChange={e => { setDisplayName(e.target.value); setSaveState('idle') }} />
          <div className="mt-4 flex items-center gap-3">
            <button type="submit" disabled={saveState === 'saving' || !displayName.trim()} className="btn">
              {saveState === 'saving' ? 'Saving…' : 'Save'}
            </button>
            {saveState === 'saved' && <span className="text-sm text-emerald-300">Saved</span>}
            {saveState === 'error' && <span className="text-sm text-red-300">Could not save. Try again.</span>}
          </div>
        </form>

        <section className={card}>
          <h2 className="font-display text-xl">Chemistry Passport</h2>
          <p className="mt-1 text-sm text-white/60">Your intent, conversation style and interests decide who you can be introduced to. Only shared interests are ever shown to the other person.</p>
          <Link href="/auth/email?mode=verify" className="btn-quiet mt-4 mr-2">Verify email</Link>
          <Link href="/chemistry/passport" className="btn-quiet mt-4">Edit Chemistry Passport</Link>
        </section>

        <section className={card}>
          <h2 className="font-display text-xl">Safety</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link href="/settings/blocked" className="btn-quiet">Blocked people</Link>
            <Link href="/safety" className="rounded-xl bg-white/5 px-4 py-2.5 font-semibold hover:bg-white/10">Safety &amp; reporting</Link>
            <button type="button" onClick={signOut} className="rounded-xl bg-white/5 px-4 py-2.5 font-semibold hover:bg-white/10">Sign out</button>
          </div>
        </section>

        <form onSubmit={deleteAccount} className="rounded-lg border border-red-400/30 bg-red-500/5 p-5 sm:p-6">
          <h2 className="font-display text-xl text-red-200">Delete account</h2>
          <p className="mt-1 text-sm text-white/70">
            Permanently deletes your account, Chemistry Passport, Vibes, Connections (including Spark Cards and shared
            creations) and messages. This cannot be undone. Safety reports from live sessions may be retained for
            moderation, as described in the <Link href="/privacy" className="text-violet-300 underline">Privacy Policy</Link>.
          </p>
          <label htmlFor="deletePassword" className="mt-4 block text-sm font-semibold text-white/80">Current password</label>
          <input id="deletePassword" type="password" autoComplete="current-password" className={input} value={password} onChange={e => setPassword(e.target.value)} />
          <label htmlFor="deleteConfirm" className="mt-3 block text-sm font-semibold text-white/80">Type DELETE to confirm</label>
          <input id="deleteConfirm" className={input} value={confirmation} onChange={e => setConfirmation(e.target.value)} autoCapitalize="characters" />
          {deleteError && <p role="alert" className="mt-3 text-sm text-red-300">{deleteError}</p>}
          <button type="submit" disabled={deleting || !password || confirmation.trim() !== 'DELETE'} className="mt-4 inline-flex min-h-12 items-center rounded-md bg-red-700 px-5 py-2.5 font-semibold text-white hover:bg-red-600 disabled:opacity-40">
            {deleting ? 'Deleting…' : 'Delete my account'}
          </button>
        </form>
      </div>
    </MainLayout>
  )
}
