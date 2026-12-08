import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const PUBLIC_PATHS = [
  '/',
  '/auth/signin',
  '/auth/email',
  '/auth/signup',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/privacy',
  '/terms',
  '/community-guidelines',
  '/support',
  '/safety',
  '/moderation', // UI shell only; API requires a separate server-only administrator token.
  '/sessions',
]

// Static files in public/ are served from the site root, not /public/.
const PUBLIC_ASSETS = new Set(['/manifest.json', '/brandmark.png', '/icon-192.png', '/icon-512.png', '/icon.svg', '/apple-touch-icon.png', '/og-image.png', '/favicon.ico'])

function isPublicPath(pathname: string) {
  if (PUBLIC_ASSETS.has(pathname)) return true
  return PUBLIC_PATHS.some(path => {
    if (path === '/') return pathname === '/'
    return pathname === path || pathname.startsWith(`${path}/`)
  })
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const forwardedHost = request.headers.get('x-forwarded-host')
  const host = (forwardedHost || request.headers.get('host') || '').split(':')[0].toLowerCase()

  if (host === 'meeetopia.netlify.app') {
    const canonical = request.nextUrl.clone()
    canonical.protocol = 'https:'
    canonical.host = 'meetopia-live.netlify.app'
    canonical.port = ''
    return NextResponse.redirect(canonical, 308)
  }

  // API handlers return their own 401/403 responses and should never be redirected to HTML.
  if (pathname.startsWith('/api/') || isPublicPath(pathname)) {
    return NextResponse.next()
  }

  const sessionCookie = request.cookies.get('meetopia_session')
  if (!sessionCookie) {
    const signinUrl = new URL('/auth/signin', request.url)
    signinUrl.searchParams.set('next', pathname)
    return NextResponse.redirect(signinUrl)
  }

  return NextResponse.next()
}

export const config = {
  // Static files in /public (manifest, icons, brand images, robots) are fetched
  // without the session cookie (browsers fetch manifests credential-less and the
  // image optimizer fetches sources server-side), so they must never be redirected
  // to the sign-in page. API routes keep their own auth.
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|manifest\\.json|robots\\.txt|sitemap\\.xml|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt)$).*)'],
}
