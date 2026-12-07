'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import MainLayout from '@/components/Layout/MainLayout'

type NotificationItem = {
  id: string
  type: string
  title: string
  body: string
  data: {
    path?: string
    connectionId?: string
  } | null
  readAt: string | null
  createdAt: string
}

function formatTime(date: string) {
  const value = new Date(date)
  const now = new Date()
  if (value.toDateString() === now.toDateString()) {
    return value.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
  return value.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export default function NotificationsPage() {
  const router = useRouter()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    try {
      const response = await fetch('/api/notifications', {
        cache: 'no-store',
        credentials: 'same-origin',
      })

      if (response.status === 401) {
        router.replace('/auth/signin?next=/notifications')
        return
      }

      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load notifications.')
      setItems(data.notifications || [])
      setError(null)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load notifications.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const markAllRead = async () => {
    await fetch('/api/notifications', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    })

    setItems(current =>
      current.map(item => ({
        ...item,
        readAt: item.readAt || new Date().toISOString(),
      })),
    )
    window.dispatchEvent(new CustomEvent('meetopia-notifications-changed'))
  }

  const openNotification = async (item: NotificationItem) => {
    if (!item.readAt) {
      await fetch('/api/notifications', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [item.id] }),
      })
      window.dispatchEvent(new CustomEvent('meetopia-notifications-changed'))
    }

    const path =
      item.data && typeof item.data.path === 'string'
        ? item.data.path
        : item.data?.connectionId
          ? `/connections/${item.data.connectionId}`
          : '/connections'

    router.push(path)
  }

  return (
    <MainLayout>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-ink-soft">Activity</p>
            <h1 className="font-display mt-1 text-4xl tracking-[-0.03em] text-ink">Notifications</h1>
            <p className="mt-2 text-sm leading-6 text-ink-soft">
              Messages and call attempts from people you already connected with.
            </p>
          </div>
          {items.some(item => !item.readAt) && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="btn-quiet shrink-0"
            >
              Mark all read
            </button>
          )}
        </div>

        {error && <div className="mt-6 rounded-md border border-danger/30 bg-night-raised p-4 text-danger-text">{error}</div>}

        <section className="mt-8 overflow-hidden rounded-lg bg-paper-raised ring-1 ring-line">
          {isLoading ? (
            <div className="p-8 text-ink-soft">Loading notifications…</div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center">
              <div className="font-display text-3xl text-signal">✓</div>
              <h2 className="font-display mt-3 text-3xl text-ink">You are caught up</h2>
              <p className="mt-2 text-sm text-ink-soft">
                New Connection messages and call attempts will show here.
              </p>
              <Link href="/connections" className="btn mt-5">
                Open Connections
              </Link>
            </div>
          ) : (
            items.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void openNotification(item)}
                className={`flex min-h-16 w-full gap-3 p-4 text-left transition hover:bg-paper sm:p-5 ${
                  index > 0 ? 'border-t border-line' : ''
                } ${!item.readAt ? 'bg-brand/5' : ''}`}
              >
                <span
                  className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${
                    item.readAt ? 'bg-line' : 'bg-brand'
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-3">
                    <span className="truncate font-semibold text-ink">{item.title}</span>
                    <span className="shrink-0 text-xs text-mist">{formatTime(item.createdAt)}</span>
                  </span>
                  <span className="mt-1 block text-sm leading-5 text-ink-soft">{item.body}</span>
                </span>
              </button>
            ))
          )}
        </section>
      </main>
    </MainLayout>
  )
}
