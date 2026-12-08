'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setMessage(null)
    setError(null)
    setIsLoading(true)

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not send reset link.')
      setMessage(data.message || 'Check your email for a reset link.')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not send reset link.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-5 py-12 text-ink">
      <div className="w-full max-w-md">
        <Link href="/" className="font-display block text-center text-[1.7rem] tracking-[-0.03em]">
          <span className="text-signal">Meet</span>opia
        </Link>
        <h1 className="font-display mt-8 text-center text-4xl tracking-[-0.03em]">Reset your password</h1>
        <p className="mt-3 text-center text-sm text-ink-soft">Enter the email or username on your account.</p>
        {message && <div className="mt-6 rounded-md border border-success/30 bg-night-raised p-3 text-sm text-success">{message}</div>}
        {message && <p className="mt-3 text-center text-sm text-ink-soft">Not in your inbox within a few minutes? Check your spam or junk folder, and mark the email &ldquo;Not spam&rdquo; so future Meetopia emails arrive normally. The link expires after 30 minutes. Asking again within those 30 minutes won&rsquo;t send a second email, so look for the first one.</p>}
        {error && <div role="alert" className="mt-6 rounded-md border border-danger/30 bg-night-raised p-3 text-sm text-danger-text">{error}</div>}
        <form onSubmit={submit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="identifier" className="block text-sm font-medium">Email or username</label>
            <input id="identifier" type="text" autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} className="field mt-2" />
          </div>
          <button type="submit" disabled={isLoading} className="btn w-full">{isLoading ? 'Sending…' : 'Send reset link'}</button>
        </form>
        <p className="mt-8 text-center"><Link href="/auth/signin" className="text-sm font-semibold underline underline-offset-4">Back to sign in</Link></p>
      </div>
    </main>
  )
}
