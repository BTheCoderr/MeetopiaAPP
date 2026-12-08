import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth/session'
import { prisma } from '@/lib/prisma'
import { issueTurnCredentials, issueCloudflareTurnCredentials } from '@/lib/turnCredentials'
import { edgeSecret, edgeAccountAllowlisted } from '@/lib/edgeAuth'
const headers = { 'Cache-Control': 'private, no-store' }
export async function GET(request: NextRequest) {
  const id = request.cookies.get('meetopia_session')?.value
  const session = id ? await getSession(id) : null
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401, headers })
  if (process.env.MEETOPIA_DEPLOY_ENV === 'staging' && (!edgeSecret() || !edgeAccountAllowlisted(session.userId))) return NextResponse.json({ error: 'Video access unavailable' }, { status: 403, headers })
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { adultConfirmedAt: true, moderationStatus: true } })
  if (!user?.adultConfirmedAt || user.moderationStatus !== 'ACTIVE') return NextResponse.json({ error: 'Video access unavailable' }, { status: 403, headers })
  const relay = process.env.EDGE_PILOT_TURN_MODE === 'cloudflare' ? await issueCloudflareTurnCredentials(session.userId) : issueTurnCredentials(session.userId)
  return NextResponse.json(relay || { expiresAt: null, iceServers: [] }, { headers })
}
