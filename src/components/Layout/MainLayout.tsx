'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import IncomingConnectionCall from '@/components/IncomingConnectionCall'

interface MainLayoutProps {
  children: React.ReactNode
}

const navItems = [
  { href: '/', label: 'Home' },
  { href: '/start', label: 'Start' },
  { href: '/sessions', label: 'Vibe Sessions' },
  { href: '/connections', label: 'Connections' },
  { href: '/notifications', label: 'Alerts' },
  { href: '/profile', label: 'Account' },
]

export default function MainLayout({ children }: MainLayoutProps) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationCount, setNotificationCount] = useState(0)

  useEffect(() => {
    let cancelled = false

    const loadNotificationCount = async () => {
      try {
        const response = await fetch('/api/notifications', {
          cache: 'no-store',
          credentials: 'same-origin',
        })
        if (!response.ok) return
        const data = await response.json()
        if (!cancelled) setNotificationCount(Number(data.unreadCount) || 0)
      } catch {
        // Public pages and brief reconnects should not interrupt navigation.
      }
    }

    void loadNotificationCount()
    const interval = window.setInterval(loadNotificationCount, 30_000)
    const onChanged = () => void loadNotificationCount()
    window.addEventListener('meetopia-notifications-changed', onChanged)

    return () => {
      cancelled = true
      window.clearInterval(interval)
      window.removeEventListener('meetopia-notifications-changed', onChanged)
    }
  }, [])

  return (
    <div className="min-h-screen bg-[#0B0B12] text-white flex flex-col">
      <IncomingConnectionCall />
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0B12]/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="shrink-0" onClick={() => setMenuOpen(false)}>
            <span className="text-2xl font-black tracking-tight sm:text-[1.7rem]">
              <span className="text-violet-300">Meet</span>
              <span className="text-white">opia</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 sm:flex" aria-label="Primary navigation">
            {navItems.map(item => {
              const active =
                pathname === item.href ||
                (item.href !== '/' && pathname.startsWith(`${item.href}/`))
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-violet-500/20 text-white'
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {item.label}
                    {item.href === '/notifications' && notificationCount > 0 && (
                      <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-violet-500 px-1.5 py-0.5 text-[10px] font-black text-white">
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#14141F] text-white sm:hidden"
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
          <nav className="border-t border-white/10 bg-[#14141F] px-4 pb-4 pt-2 sm:hidden" aria-label="Mobile navigation">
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
                    className={`rounded-xl px-4 py-3 text-base font-semibold transition-colors ${
                      active ? 'bg-violet-500/20 text-white' : 'text-white/80 hover:bg-white/10'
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

      <footer className="mt-auto border-t border-white/10 bg-[#14141F]">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-white/60">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/community-guidelines" className="hover:text-white">Guidelines</Link>
            <Link href="/support" className="hover:text-white">Support</Link>
            <Link href="/safety" className="hover:text-white">Safety</Link>
          </nav>
          <p className="mt-3 text-center text-xs text-white/45 sm:text-sm">
            © {new Date().getFullYear()} Meetopia — Talk first. Vibe after.
          </p>
        </div>
      </footer>
    </div>
  )
}
