import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth/session'
import { parseChemistryPassport } from '@/lib/chemistryPassport'
import { edgeSecret, bindEdgeSession, issueEdgeToken, edgeAccountAllowlisted } from '@/lib/edgeAuth'
const headers = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  const key = edgeSecret()
  if (!key) return NextResponse.json({ error: 'Not found' }, { status: 404, headers })
  try {
    const id = request.cookies.get('meetopia_session')?.value
    const session = id ? await getSession(id) : null
    if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401, headers })
    if (!edgeAccountAllowlisted(session.userId)) return NextResponse.json({ error: 'Video unavailable' }, { status: 403, headers })
    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: {
      id: true, moderationStatus: true, moderationVersion: true, adultConfirmedAt: true,
      chemistryIntent: true, chemistryStyle: true, chemistryInterests: true,
      blocksMade: { select: { blockedId: true }, take: 1001 },
    } })
    const passport = parseChemistryPassport({ intent: user?.chemistryIntent, style: user?.chemistryStyle, interests: user?.chemistryInterests })
    if (!user || user.moderationStatus !== 'ACTIVE' || !user.adultConfirmedAt || !passport || user.blocksMade.length > 1000 || session.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'Video unavailable' }, { status: 403, headers })
    }
    return NextResponse.json(issueEdgeToken(key, {
      sub: user.id, accountVersion: user.moderationVersion, sessionBinding: bindEdgeSession(key, user.id, session.id),
      passport, blocked: user.blocksMade.map(b => b.blockedId),
    }, session.expiresAt.getTime()), { headers })
  } catch { return NextResponse.json({ error: 'Unavailable' }, { status: 503, headers }) }
}
