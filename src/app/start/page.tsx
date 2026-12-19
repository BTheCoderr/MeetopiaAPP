'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function StartPage() {
  const router = useRouter()
  const [confirmed, setConfirmed] = useState(false)
  const [alreadyConfirmed, setAlreadyConfirmed] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch('/api/auth/adult-confirmation', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        })
        if (response.status === 401) {
          router.replace('/auth/signin?next=/start')
          return
        }
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Could not verify your account.')
        setAlreadyConfirmed(Boolean(data.confirmed))
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Could not verify your account.')
      } finally {
        setIsLoading(false)
      }
    }

    void load()
  }, [router])

  const enterIntroductions = async () => {
    const res = await fetch('/api/chemistry/passport', { credentials: 'same-origin', cache: 'no-store' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not verify your Chemistry Passport.')
    router.push(data.complete ? '/sessions' : '/chemistry/passport')
  }

  const begin = async () => {
    if (alreadyConfirmed) {
      setIsSaving(true); setError(null)
      try { await enterIntroductions() }
      catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not begin.') }
      finally { setIsSaving(false) }
      return
    }

    if (!confirmed) {
      setError('Confirm that you are 18 or older to continue.')
      return
    }

    setIsSaving(true)
    setError(null)
    try {
      const response = await fetch('/api/auth/adult-confirmation', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(data?.error || `Could not save confirmation (HTTP ${response.status}).`)
      }
      await enterIntroductions()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save confirmation.')
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-night text-white">Getting Meetopia ready…</div>
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-night px-5 text-white">
      <div className="w-full max-w-md">
        <p className="font-display text-lg tracking-[-0.03em]"><span className="text-signal">Meet</span>opia</p>
        <h1 className="font-display mt-6 text-5xl tracking-[-0.03em]">Talk first.</h1>
        <p className="mt-4 text-white/70">
          Create a Chemistry Passport, then both agree before a video introduction begins.
        </p>

        {error && (
          <div className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {!alreadyConfirmed && (
          <label className="mt-6 flex items-start gap-3 border-y border-white/15 py-4">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={event => setConfirmed(event.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span className="text-sm text-white/80">
              I confirm that I am 18 or older and agree to follow the community and safety rules.
            </span>
          </label>
        )}

        <button
          onClick={() => void begin()}
          disabled={isSaving}
          className="btn mt-6 w-full"
        >
          {alreadyConfirmed ? 'Continue to Chemistry Passport' : isSaving ? 'Starting…' : 'I’m 18+ — Continue'}
        </button>

        <div className="mt-5 flex justify-center gap-4 text-xs text-white/50">
          <Link href="/safety" className="hover:text-white">Safety</Link>
          <Link href="/community-guidelines" className="hover:text-white">Guidelines</Link>
          <Link href="/terms" className="hover:text-white">Terms</Link>
        </div>
      </div>
    </main>
  )
}
