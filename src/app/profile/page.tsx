'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import MainLayout from '@/components/Layout/MainLayout'

interface Profile {
  id: string
  email: string
  name: string | null
  bio: string | null
  interests: string[]
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [interests, setInterests] = useState<string[]>([])
  const [newInterest, setNewInterest] = useState('')
  const router = useRouter()

  useEffect(() => {
    fetchProfile()
  }, [])

  const fetchProfile = async () => {
    try {
      const res = await fetch('/api/auth/profile')
      if (!res.ok) {
        if (res.status === 401) {
          router.push('/auth/signin')
          return
        }
        throw new Error('Failed to fetch profile')
      }

      const data = await res.json()
      setProfile(data)
      setName(data.name || '')
      setBio(data.bio || '')
      setInterests(data.interests || [])
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, bio, interests })
      })

      if (!res.ok) {
        throw new Error('Failed to update profile')
      }

      const data = await res.json()
      setProfile(data)
    } catch (err: any) {
      setError(err.message)
    }
  }

  const addInterest = (e: React.FormEvent) => {
    e.preventDefault()
    if (newInterest.trim() && !interests.includes(newInterest.trim())) {
      setInterests([...interests, newInterest.trim()])
      setNewInterest('')
    }
  }

  const removeInterest = (interest: string) => {
    setInterests(interests.filter(i => i !== interest))
  }

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex flex-1 items-center justify-center py-24 text-ink-soft">
          Loading…
        </div>
      </MainLayout>
    )
  }

  return (
    <MainLayout>
    <div className="bg-paper py-12 text-ink">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-line bg-paper-raised">
          <div className="px-4 py-5 sm:p-6">
            <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h1 className="font-display text-4xl tracking-[-0.03em]">Profile</h1>
              <Link
                href="/settings/blocked"
                className="btn-quiet"
              >
                Blocked users
              </Link>
            </div>

            {error && (
              <div className="mb-4 rounded-md border border-danger/30 bg-white p-3 text-danger">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-ink-soft">
                  Email
                </label>
                <input
                  type="email"
                  id="email"
                  value={profile?.email || ''}
                  disabled
                  className="field mt-1 w-full text-mist"
                />
              </div>

              <div>
                <label htmlFor="name" className="block text-sm font-medium text-ink-soft">
                  Display name
                </label>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="field mt-1 w-full"
                />
              </div>

              <div>
                <label htmlFor="bio" className="block text-sm font-medium text-ink-soft">
                  Bio
                </label>
                <textarea
                  id="bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="field mt-1 w-full"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-soft">
                  Interests
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {interests.map(interest => (
                    <span
                      key={interest}
                      className="inline-flex min-h-9 items-center rounded-full bg-brand/10 px-3 py-1 text-sm font-medium text-brand-deep"
                    >
                      {interest}
                      <button
                        type="button"
                        onClick={() => removeInterest(interest)}
                        className="ml-2 text-brand-deep"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={newInterest}
                    onChange={(e) => setNewInterest(e.target.value)}
                    placeholder="Add an interest"
                    className="field min-w-0 flex-1"
                  />
                  <button
                    type="button"
                    onClick={addInterest}
                    className="btn"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="pt-4">
                <button
                  type="submit"
                  className="btn w-full"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
    </MainLayout>
  )
} 