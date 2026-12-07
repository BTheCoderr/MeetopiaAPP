'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import MainLayout from '@/components/Layout/MainLayout'
import { useConnectionPresence } from '@/hooks/useConnectionPresence'

type ConnectionPerson = {
  id: string
  username: string
  displayName: string | null
  lastSeenAt: string | null
}

type LastMessage = {
  id: string
  content: string
  createdAt: string
  mine: boolean
}

type Connection = {
  id: string
  createdAt: string
  person: ConnectionPerson
  lastMessage: LastMessage | null
  unreadCount: number
  realtimeProof: string
}

function formatActivity(date: string) {
  const value = new Date(date)
  const now = new Date()
  const sameDay = value.toDateString() === now.toDateString()

  if (sameDay) {
    return value.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }

  return value.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function lastSeenLabel(person: ConnectionPerson, online: boolean) {
  if (online) return 'Online'
  if (!person.lastSeenAt) return 'Offline'

  const minutes = Math.floor((Date.now() - new Date(person.lastSeenAt).getTime()) / 60_000)
  if (minutes < 2) return 'Active recently'
  if (minutes < 60) return `Active ${minutes}m ago`
  if (minutes < 24 * 60) return `Active ${Math.floor(minutes / 60)}h ago`
  return 'Offline'
}

export default function ConnectionsPage() {
  const router = useRouter()
  const [connections, setConnections] = useState<Connection[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>('unsupported')

  const onlineByConnection = useConnectionPresence(
    connections.map(connection => ({
      id: connection.id,
      realtimeProof: connection.realtimeProof,
    })),
  )

  useEffect(() => {
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission)
    }
  }, [])

  const loadConnections = useCallback(async (quiet = false) => {
    try {
      const response = await fetch('/api/connections', {
        cache: 'no-store',
        credentials: 'same-origin',
      })

      if (response.status === 401) {
        router.replace('/auth/signin?next=/connections')
        return
      }

      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load Connections.')

      setConnections(data.connections || [])
      if (!quiet) setError(null)
    } catch (loadError) {
      if (!quiet) {
        setError(loadError instanceof Error ? loadError.message : 'Could not load Connections.')
      }
    } finally {
      if (!quiet) setIsLoading(false)
    }
  }, [router])

  useEffect(() => {
    void loadConnections()

    const fallback = window.setInterval(() => {
      void loadConnections(true)
    }, 30_000)

    const onLiveMessage = () => void loadConnections(true)
    const onNotificationsChanged = () => void loadConnections(true)
    window.addEventListener('meetopia-connection-message', onLiveMessage)
    window.addEventListener('meetopia-notifications-changed', onNotificationsChanged)

    return () => {
      window.clearInterval(fallback)
      window.removeEventListener('meetopia-connection-message', onLiveMessage)
      window.removeEventListener('meetopia-notifications-changed', onNotificationsChanged)
    }
  }, [loadConnections])

  const blockPerson = async (person: ConnectionPerson) => {
    const name = person.displayName || person.username
    if (!window.confirm(`Block ${name}? You will not be matched with them again.`)) return

    const response = await fetch('/api/blocks', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blockedUserId: person.id }),
    })

    if (response.ok) {
      setConnections(current => current.filter(connection => connection.person.id !== person.id))
      return
    }

    const data = await response.json()
    setError(data.error || 'Could not block this person.')
  }

  const totalUnread = connections.reduce((sum, connection) => sum + connection.unreadCount, 0)

  return (
    <MainLayout>
      <section className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm text-ink-soft">
              Both of you chose it
            </p>
            <h1 className="font-display mt-1 text-4xl tracking-[-0.03em] text-ink sm:text-5xl">
              Connections
              {totalUnread > 0 && (
                <span className="ml-3 inline-flex min-w-7 items-center justify-center rounded-full bg-brand px-2 py-1 align-middle text-xs font-semibold text-white">
                  {totalUnread > 99 ? '99+' : totalUnread}
                </span>
              )}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-soft sm:text-base">
              People you both chose to Vibe with. Messages arrive live, unread messages stay counted, and you can see when a Connection is available.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row">
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={async () => {
                  const permission = await Notification.requestPermission()
                  setNotificationPermission(permission)
                }}
                className="btn-quiet"
              >
                Enable alerts
              </button>
            )}
            <Link
              href="/start"
              className="btn"
            >
              Find a new introduction
            </Link>
          </div>
        </div>

        {error && <div className="mb-6 rounded-xl bg-red-500/10 p-4 text-red-300">{error}</div>}

        {isLoading ? (
          <div className="rounded-lg bg-paper-raised p-8 text-ink-soft ring-1 ring-line">
            Loading Connections…
          </div>
        ) : connections.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line bg-paper-raised p-10 text-center">
            <div className="font-display text-4xl text-signal">♥</div>
            <h2 className="font-display mt-3 text-3xl text-ink">No Connections yet</h2>
            <p className="mx-auto mt-2 max-w-md text-ink-soft">
              Talk to someone first. If you both Vibe, you will find each other here afterward.
            </p>
            <Link
              href="/start"
              className="btn mt-6"
            >
              Start talking
            </Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg bg-paper-raised ring-1 ring-line">
            {connections.map((connection, index) => {
              const person = connection.person
              const name = person.displayName || person.username
              const activityDate = connection.lastMessage?.createdAt || connection.createdAt
              const online = onlineByConnection[connection.id] === true

              return (
                <article
                  key={connection.id}
                  className={`group p-4 transition hover:bg-paper sm:p-5 ${index > 0 ? 'border-t border-line' : ''}`}
                >
                  <div className="flex gap-3 sm:gap-4">
                    <Link
                      href={`/connections/${connection.id}`}
                      className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-semibold text-white sm:h-14 sm:w-14 sm:text-xl"
                      aria-label={`Open ${name}`}
                    >
                      {name.slice(0, 1).toUpperCase()}
                      <span
                        className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white ${
                          online ? 'bg-green-500' : 'bg-gray-300'
                        }`}
                      />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <Link href={`/connections/${connection.id}`} className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <h2 className="truncate text-base font-semibold text-ink sm:text-lg">{name}</h2>
                            {connection.unreadCount > 0 && (
                              <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                {connection.unreadCount > 99 ? '99+' : connection.unreadCount}
                              </span>
                            )}
                          </div>
                          <p className={`truncate text-xs font-medium ${online ? 'text-success' : 'text-mist'}`}>
                            {lastSeenLabel(person, online)}
                          </p>
                        </Link>
                        <span className="shrink-0 text-xs font-medium text-mist">
                          {formatActivity(activityDate)}
                        </span>
                      </div>

                      <Link
                        href={`/connections/${connection.id}`}
                        className={`mt-2 block min-h-[2.5rem] text-sm leading-5 ${
                          connection.unreadCount > 0 ? 'font-semibold text-ink' : 'text-ink-soft'
                        }`}
                      >
                        {connection.lastMessage ? (
                          <span className="line-clamp-2">
                            {connection.lastMessage.mine ? 'You: ' : ''}
                            {connection.lastMessage.content}
                          </span>
                        ) : (
                          <span className="text-mist">
                            You both Vibed. Send the first message or talk again.
                          </span>
                        )}
                      </Link>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link
                          href={`/connections/${connection.id}`}
                          className="btn h-10 px-4 text-sm"
                        >
                          Message
                        </Link>
                        <Link
                          href={`/chat/video?connection=${connection.id}`}
                          className="btn-quiet h-10 px-4 text-sm"
                        >
                          {online ? 'Call now' : 'Call again'}
                        </Link>
                        <button
                          onClick={() => void blockPerson(person)}
                          className="inline-flex h-10 items-center rounded-md px-3 text-sm font-semibold text-danger-text hover:bg-paper"
                        >
                          Block
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </MainLayout>
  )
}
