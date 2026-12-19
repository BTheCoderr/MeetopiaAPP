'use client'

import Link from 'next/link'
import { FormEvent, useEffect, useState } from 'react'

export default function ResetPasswordPage() {
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token') || '')
  }, [])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setMessage(null)
    setError(null)

    if (!token) {
      setError('This reset link is missing its token.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not reset password.')
      setMessage(data.message || 'Password updated. You can sign in now.')
      setPassword('')
      setConfirmPassword('')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not reset password.')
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
        <h1 className="font-display mt-8 text-center text-4xl tracking-[-0.03em]">Choose a new password</h1>

        {message && <div className="mt-6 rounded-md border border-success/30 bg-night-raised p-3 text-sm text-success">{message}</div>}
        {error && <div role="alert" className="mt-6 rounded-md border border-danger/30 bg-night-raised p-3 text-sm text-danger-text">{error}</div>}

        <form onSubmit={submit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="password" className="block text-sm font-medium">New password</label>
            <div className="relative mt-1">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="field pr-16"
              />
              <button type="button" onClick={() => setShowPassword(value => !value)} className="absolute inset-y-0 right-0 min-w-11 px-3 text-sm font-medium">
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium">Confirm new password</label>
            <div className="relative mt-1">
              <input
                id="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="field pr-16"
              />
              <button type="button" onClick={() => setShowConfirmPassword(value => !value)} className="absolute inset-y-0 right-0 min-w-11 px-3 text-sm font-medium">
                {showConfirmPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn w-full"
          >
            {isLoading ? 'Updating…' : 'Update password'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link href="/auth/signin" className="text-sm font-semibold underline underline-offset-4">
            Sign in
          </Link>
        </div>
      </div>
    </main>
  )
}
