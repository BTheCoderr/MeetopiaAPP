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
    <main className="min-h-screen bg-[#0B0B12] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-[#14141F] p-8 shadow">
        <h1 className="text-center text-3xl font-bold">
          <span className="text-violet-300">Meet</span>
          <span className="text-white/80">opia</span>
        </h1>
        <h2 className="mt-6 text-center text-2xl font-bold text-white">Reset your password</h2>
        <p className="mt-2 text-center text-sm text-white/70">
          Enter the email or username on your account.
        </p>

        {message && <div className="mt-6 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</div>}
        {error && <div className="mt-6 rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}

        <form onSubmit={submit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="identifier" className="block text-sm font-medium text-white/80">Email or username</label>
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              className="mt-1 block w-full rounded-md border border-white/15 px-3 py-2 shadow-sm focus:border-violet-400 focus:outline-none focus:ring-violet-400"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-md bg-violet-500 px-4 py-3 font-medium text-white hover:bg-violet-400 disabled:opacity-60"
          >
            {isLoading ? 'Sending…' : 'Send reset link'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link href="/auth/signin" className="text-sm font-medium text-violet-300 hover:text-violet-200">
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  )
}
