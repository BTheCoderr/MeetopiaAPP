import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth/session'
import { consumeResetBudget } from '@/lib/passwordResetBudget'
import { emailAuthConfig, newEmailChallenge } from '@/lib/emailAuth'
import { sendPasswordResetEmail } from '@/lib/passwordResetEmail'

const headers = { 'Cache-Control': 'private, no-store' }
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })
const generic = () => reply({ message: 'If eligible, check your email for a link and code. New or unverified accounts must first sign in with a password and verify their email.' })

export async function POST(request: NextRequest) {
  try {
    const config = emailAuthConfig()
    if (!config) return reply({ error: 'Email sign-in is not available yet. Please use your password.' }, 503)
    const body = await request.json().catch(() => null)
    if (body?.purpose !== 'signin' && body?.purpose !== 'verify') return reply({ error: 'Invalid request.' }, 400)
    const purpose: 'signin' | 'verify' = body.purpose
    const sessionId = request.cookies.get('meetopia_session')?.value
    const session = purpose === 'verify' && sessionId ? await getSession(sessionId) : null
    if (purpose === 'verify' && !session) return reply({ error: 'Sign in with your password first.' }, 401)
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (purpose === 'signin' && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return reply({ error: 'Enter a valid email address.' }, 400)
    if (!await consumeResetBudget('email-auth-requests-minute')) return generic()
    const user = await prisma.user.findFirst({ where: { ...(session ? { id: session.userId } : { email, emailVerifiedAt: { not: null } }), moderationStatus: 'ACTIVE' },
      select: { id: true, email: true, emailVerifiedAt: true, moderationVersion: true } })
    if (!user) return generic()
    if (purpose === 'verify' && user.emailVerifiedAt) return reply({ message: 'Your email is already verified.', verified: true })
    const challenge = newEmailChallenge(config.secret, user.id, purpose, user.moderationVersion, sessionId)
    const claimed = await prisma.user.updateMany({
      where: { id: user.id, moderationStatus: 'ACTIVE', moderationVersion: user.moderationVersion, OR: [{ emailAuthExpiresAt: null }, { emailAuthExpiresAt: { lte: new Date() } }] },
      data: challenge.data,
    })
    if (claimed.count !== 1) return generic()
    if (!await consumeResetBudget('email-auth-sends-day')) return generic()
    // No outbound messages from CI or temporary staging, even if a key is accidentally present.
    if (process.env.MEETOPIA_DEPLOY_ENV === 'ci' || process.env.MEETOPIA_DEPLOY_ENV === 'staging') return generic()
    const url = new URL('/auth/email', config.mail.origin)
    // Fragments do not reach HTTP request logs. GET never consumes a credential.
    url.hash = new URLSearchParams({ token: challenge.token, purpose }).toString()
    const sent = await sendPasswordResetEmail(config.mail, { to: user.email,
      subject: purpose === 'verify' ? 'Verify your Meetopia email' : 'Your Meetopia sign-in link',
      text: ['Meetopia — Talk first. Vibe after.', '', purpose === 'verify' ? 'Verify your email from the same signed-in browser or enter the code in the app.' : 'Use this link to sign in, or enter the code inside Meetopia.', url.toString(), '', 'Your one-time code: ' + challenge.code, '', 'Expires in 10 minutes. Do not share this code or link. Ignore this email if you did not request it.'].join('\n') })
    if (!sent) console.warn('Meetopia email authentication delivery not confirmed')
    return generic()
  } catch {
    console.error('Meetopia email authentication request failed')
    return reply({ error: 'Could not request an email. Try again later.' }, 503)
  }
}
