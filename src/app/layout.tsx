import type { Metadata, Viewport } from 'next'
import { Fraunces, Outfit } from 'next/font/google'
import './globals.css'

const display = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
})

const sans = Outfit({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
})

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#000000',
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  title: 'Meetopia — Talk First. Vibe After.',
  description: 'Meetopia introduces adults through shared interests. Build a Chemistry Passport, both agree before video, then meet in an interactive Vibe Room. 18+ only.',
  keywords: 'video dating, chemistry passport, vibe room, consent-based introductions, shared activities, meaningful connections, 18+',
  authors: [{ name: 'Meetopia Team' }],
  robots: 'index, follow',
  manifest: '/manifest.json',
  icons: { icon: '/favicon.ico', apple: '/apple-touch-icon.png' },
  appleWebApp: {
    capable: true,
    title: 'Meetopia',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    title: 'Meetopia — Talk First. Vibe After.',
    description: 'Consent-first introductions for adults: a Chemistry Passport, a mutual yes, then an interactive Vibe Room. 18+ only.',
    type: 'website',
    locale: 'en_US',
    siteName: 'Meetopia',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Meetopia — Video-first dating app'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Meetopia — Talk First. Vibe After.',
    description: 'Consent-first introductions for adults: a Chemistry Passport, a mutual yes, then an interactive Vibe Room. 18+ only.',
    images: ['/og-image.png']
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable} font-sans antialiased`}>{children}</body>
    </html>
  )
}
