'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Logo from '@/components/Logo'
import IncomingConnectionCall from '@/components/IncomingConnectionCall'

interface MainLayoutProps {
  children: React.ReactNode
  editorial?: boolean
}

const memberNav = [
  { href: '/', label: 'Home' },
  { href: '/sessions', label: 'Vibe Sessions' },
  { href: '/connections', label: 'Connections' },
  { href: '/notifications', label: 'Alerts' },
  { href: '/profile', label: 'Account' },
]

const guestNav = [
  { href: '/', label: 'Home' },
  { href: '/sessions', label: 'Vibe Sessions' },
  { href: '/auth/signin', label: 'Sign in' },
  { href: '/auth/signup', label: 'Join Meetopia' },
]

export default function MainLayout({ children, editorial = false }: MainLayoutProps) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationCount, setNotificationCount] = useState(0)
  const [isMember, setIsMember] = useState(false)
  const navItems = isMember ? memberNav : guestNav

  useEffect(() => {
    let cancelled = false

    let interval = 0

    const loadNotificationCount = async () => {
      try {
        const response = await fetch('/api/notifications', {
          cache: 'no-store',
          credentials: 'same-origin',
        })
        if (response.status === 401) {
          window.clearInterval(interval)
          if (!cancelled) { setNotificationCount(0); setIsMember(false) }
          return
        }
        if (!response.ok) return
        const data = await response.json()
        if (!cancelled) { setNotificationCount(Number(data.unreadCount) || 0); setIsMember(true) }
      } catch {
        // Public pages and brief reconnects should not interrupt navigation.
      }
    }

    void loadNotificationCount()
    interval = window.setInterval(loadNotificationCount, 30_000)
    const onChanged = () => void loadNotificationCount()
    window.addEventListener('meetopia-notifications-changed', onChanged)

    return () => {
      cancelled = true
      window.clearInterval(interval)
      window.removeEventListener('meetopia-notifications-changed', onChanged)
    }
  }, [])

  return (
    <div className={editorial ? "meet-editorial-shell flex min-h-screen flex-col" : "flex min-h-screen flex-col bg-paper text-ink"}>
      <IncomingConnectionCall />
      <header className="meet-shell-header sticky top-0 z-40 border-b border-line bg-paper/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Logo className="shrink-0" onClick={() => setMenuOpen(false)} />

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
            {navItems.map(item => {
              const active =
                pathname === item.href ||
                (item.href !== '/' && pathname.startsWith(`${item.href}/`))
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-11 items-center px-3 text-sm font-medium ${
                    active
                      ? 'text-ink underline decoration-brand decoration-2 underline-offset-8'
                      : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {item.label}
                    {item.href === '/notifications' && notificationCount > 0 && (
                      <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {notificationCount > 99 ? '99+' : notificationCount}
                      </span>
                    )}
                  </span>
                </Link>
              )
            })}
          </nav>

          <button
            type="button"
            onClick={() => setMenuOpen(open => !open)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line bg-paper-raised text-ink lg:hidden"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          >
            {menuOpen ? (
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>

        {menuOpen && (
          <nav className="border-t border-line bg-paper px-4 pb-4 pt-2 lg:hidden" aria-label="Mobile navigation">
            <div className="mx-auto grid max-w-6xl gap-1">
              {navItems.map(item => {
                const active =
                pathname === item.href ||
                (item.href !== '/' && pathname.startsWith(`${item.href}/`))
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={`min-h-11 rounded-md px-4 py-3 text-base font-medium ${
                      active ? 'bg-night text-white' : 'text-ink hover:bg-paper-raised'
                    }`}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="meet-shell-footer mt-auto border-t border-line pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-ink-soft">
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
            <Link href="/community-guidelines" className="hover:text-ink">Guidelines</Link>
            <Link href="/support" className="hover:text-ink">Support</Link>
            <Link href="/safety" className="hover:text-ink">Safety</Link>
          </nav>
          <p className="mt-3 text-center text-xs text-mist sm:text-sm">
            © {new Date().getFullYear()} Meetopia — Talk first. Vibe after.
          </p>
        </div>
      </footer>
    </div>
  )
}
