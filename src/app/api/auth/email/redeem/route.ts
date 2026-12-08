import { randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth/session'
import { consumeResetBudget } from '@/lib/passwordResetBudget'
import { emailAuthConfig, hashLink, hashCode, clearEmailChallenge } from '@/lib/emailAuth'

const headers = { 'Cache-Control': 'private, no-store' }
const fail = () => NextResponse.json({ error: 'This link or code is invalid, expired or unavailable. Request a new one.' }, { status: 400, headers })

export async function POST(request: NextRequest) {
  try {
    const config = emailAuthConfig()
    if (!config) return NextResponse.json({ error: 'Email sign-in is not available yet.' }, { status: 503, headers })
    const body = await request.json().catch(() => null)
    const purpose = body?.purpose
    if (purpose !== 'signin' && purpose !== 'verify') return fail()
    const token = typeof body.token === 'string' && /^[a-f0-9]{64}$/.test(body.token) ? body.token : null
    const code = typeof body.code === 'string' && /^[0-9]{6}$/.test(body.code) ? body.code : null
    if ((!token && !code) || (token && code) || !await consumeResetBudget('email-auth-redeem-minute')) return fail()
    const sessionId = request.cookies.get('meetopia_session')?.value
    const session = purpose === 'verify' && sessionId ? await getSession(sessionId) : null
    if (purpose === 'verify' && !session) return fail()
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!token && !session && (!email || email.length > 254)) return fail()
    const user = await prisma.user.findFirst({ where: {
      ...(session ? { id: session.userId } : token ? { emailAuthLinkHash: hashLink(token) } : { email }),
      moderationStatus: 'ACTIVE', emailAuthPurpose: purpose, emailAuthExpiresAt: { gt: new Date() }, emailAuthAttempts: { lt: 5 },
      ...(purpose === 'signin' ? { emailVerifiedAt: { not: null } } : { emailAuthSessionHash: hashLink(sessionId!) }),
    }, select: { id: true, moderationVersion: true, emailAuthVersion: true, emailAuthLinkHash: true, emailAuthCodeHash: true } })
    if (!user || user.emailAuthVersion !== user.moderationVersion || !user.emailAuthLinkHash) return fail()
    const condition = { id: user.id, moderationStatus: 'ACTIVE', moderationVersion: user.moderationVersion, emailAuthVersion: user.moderationVersion,
      emailAuthLinkHash: user.emailAuthLinkHash, emailAuthPurpose: purpose, emailAuthExpiresAt: { gt: new Date() }, emailAuthAttempts: { lt: 5 } }
    const valid = token ? hashLink(token) === user.emailAuthLinkHash : hashCode(config.secret,user.id,code!) === user.emailAuthCodeHash
    if (!valid) {
      if (code) await prisma.user.updateMany({ where: condition, data: { emailAuthAttempts: { increment: 1 } } })
      return fail()
    }
    const result = await prisma.$transaction(async tx => {
      // Bind initial verification to the same existing authenticated session.
      if (purpose === 'verify' && !await tx.session.findFirst({ where: { id: sessionId, userId: user.id, expiresAt: { gt: new Date() } } })) return null
      const claimed = await tx.user.updateMany({ where: condition, data: { ...clearEmailChallenge, ...(purpose === 'verify' ? { emailVerifiedAt: new Date() } : {}) } })
      if (claimed.count !== 1) return null
      if (purpose === 'verify') return { verified: true as const, session: null }
      const newSession = await tx.session.create({ data: { id: randomBytes(32).toString('hex'), token: randomBytes(32).toString('hex'), userId: user.id, expiresAt: new Date(Date.now() + 7*86400000) } })
      return { verified: true as const, session: newSession }
    })
    if (!result) return fail()
    const response = NextResponse.json({ success: true, verified: true }, { headers })
    if (result.session) response.cookies.set('meetopia_session', result.session.id, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires: result.session.expiresAt })
    return response
  } catch {
    console.error('Meetopia email authentication redemption failed')
    return NextResponse.json({ error: 'Could not complete email authentication.' }, { status: 503, headers })
  }
}
