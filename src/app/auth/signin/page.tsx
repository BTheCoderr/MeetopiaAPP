'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Logo from '@/components/Logo'

export default function SignInPage() {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsLoading(true)

    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password })
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || data.message || 'Failed to sign in')
      }

      const nextPath = new URLSearchParams(window.location.search).get('next') || '/start'
      router.push(nextPath)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper px-5 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-ink">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
        <Logo stacked />
        <h1 className="font-display mt-8 text-center text-4xl tracking-[-0.03em]">Welcome back</h1>
        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          {error && (
            <div role="alert" className="rounded-md border border-danger/30 bg-night-raised px-4 py-3 text-sm text-danger-text">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="identifier" className="block text-sm font-medium">Email or username</label>
            <input id="identifier" type="text" autoComplete="username" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="field mt-2" />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium">Password</label>
              <Link href="/auth/forgot-password" className="text-sm font-medium text-signal">Forgot password?</Link>
            </div>
            <div className="relative mt-2">
              <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="field pr-16" />
              <button type="button" onClick={() => setShowPassword(value => !value)} className="absolute inset-y-0 right-0 min-w-11 px-3 text-sm font-medium" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          <button type="submit" disabled={isLoading} className="btn w-full">
            {isLoading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <Link href="/auth/email" className="btn-quiet mt-4 text-center">Sign in with an email link or code</Link>
        <p className="mt-8 text-center text-sm text-ink-soft">
          New here? <Link href="/auth/signup" className="font-semibold text-ink underline underline-offset-4">Create an account</Link>
        </p>
      </div>
    </div>
  )
}
