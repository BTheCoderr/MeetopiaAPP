import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth/session'
import { prisma } from '@/lib/prisma'
import { issueTurnCredentials, issueCloudflareTurnCredentials } from '@/lib/turnCredentials'
import { consumeTurnBudget } from '@/lib/turnBudget'
export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'private, no-store' }
export async function GET(request: NextRequest) {
  let phase = 'session'
  try {
    const id = request.cookies.get('meetopia_session')?.value
    const session = id ? await getSession(id) : null
    if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401, headers })
    phase = 'account'
    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { adultConfirmedAt: true, moderationStatus: true } })
    if (!user?.adultConfirmedAt || user.moderationStatus !== 'ACTIVE') return NextResponse.json({ error: 'Video access unavailable' }, { status: 403, headers })
    phase = 'relay'
    let relay
    if (process.env.MEETOPIA_TURN_PROVIDER === 'cloudflare') {
      phase = 'budget'
      if (!(await consumeTurnBudget(session.userId))) {
        return NextResponse.json({ error: 'Video service temporarily unavailable' }, { status: 429, headers })
      }
      phase = 'relay'
      relay = await issueCloudflareTurnCredentials(session.userId)
    } else {
      relay = issueTurnCredentials(session.userId)
    }
    return NextResponse.json(relay || { expiresAt: null, iceServers: [] }, { headers })
  } catch (cause) {
    // Never log Prisma's full error: it may contain connection details.
    const name = cause instanceof Error ? cause.name : ''
    const kind = ['PrismaClientInitializationError','PrismaClientKnownRequestError','PrismaClientUnknownRequestError','PrismaClientValidationError','PrismaClientRustPanicError'].includes(name) ? name : 'UnexpectedError'
    console.error('[Meetopia:TURN] request failed', { phase, kind })
    return NextResponse.json({ error: 'Video service temporarily unavailable' }, { status: 503, headers })
  }
}
