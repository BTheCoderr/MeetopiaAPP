'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import MainLayout from '@/components/Layout/MainLayout'

type BlockedUser = {
  id: string
  username: string
  displayName: string | null
}

type BlockRecord = {
  id: string
  createdAt: string
  blocked: BlockedUser
}

export default function BlockedUsersPage() {
  const router = useRouter()
  const [blocks, setBlocks] = useState<BlockRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch('/api/blocks', {
          cache: 'no-store',
          credentials: 'same-origin',
        })

        if (response.status === 401) {
          router.replace('/auth/signin?next=/settings/blocked')
          return
        }

        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Could not load blocked users.')
        setBlocks(data.blocks || [])
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Could not load blocked users.')
      } finally {
        setIsLoading(false)
      }
    }

    void load()
  }, [router])

  const unblock = async (record: BlockRecord) => {
    const name = record.blocked.displayName || record.blocked.username
    if (!window.confirm(`Unblock ${name}? They may be eligible to match with you again.`)) return

    const response = await fetch('/api/blocks', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blockedUserId: record.blocked.id }),
    })
    const data = await response.json().catch(() => null)

    if (!response.ok) {
      setError(data?.error || 'Could not unblock this person.')
      return
    }

    setBlocks(current => current.filter(block => block.id !== record.id))
  }

  return (
    <MainLayout>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link href="/profile" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink-soft hover:text-ink">
          ← Profile
        </Link>

        <div className="mt-5">
          <p className="text-sm text-danger-text">Safety</p>
          <h1 className="font-display mt-1 text-4xl tracking-[-0.03em] text-ink">Blocked users</h1>
          <p className="mt-3 text-sm leading-6 text-ink-soft">
            Blocked people will never be introduced to you again, and their saved Connection is removed.
          </p>
        </div>

        {error && <div className="mt-6 rounded-md border border-danger/30 bg-night-raised p-4 text-danger-text">{error}</div>}

        <section className="mt-8 overflow-hidden rounded-lg bg-paper-raised ring-1 ring-line">
          {isLoading ? (
            <div className="p-8 text-ink-soft">Loading blocked users…</div>
          ) : blocks.length === 0 ? (
            <div className="p-10 text-center">
              <div className="font-display text-3xl text-signal">✓</div>
              <h2 className="font-display mt-3 text-3xl text-ink">Nobody blocked</h2>
              <p className="mt-2 text-sm text-ink-soft">People you block will appear here so you can manage them later.</p>
            </div>
          ) : (
            blocks.map((record, index) => {
              const name = record.blocked.displayName || record.blocked.username
              return (
                <div
                  key={record.id}
                  className={`flex items-center gap-4 p-4 sm:p-5 ${index > 0 ? 'border-t border-line' : ''}`}
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand font-semibold text-white">
                    {name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold text-ink">{name}</h2>
                    <p className="truncate text-xs text-mist">@{record.blocked.username}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void unblock(record)}
                    className="btn-quiet"
                  >
                    Unblock
                  </button>
                </div>
              )
            })
          )}
        </section>
      </main>
    </MainLayout>
  )
}
