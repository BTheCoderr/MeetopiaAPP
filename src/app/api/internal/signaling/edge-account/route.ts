import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { parseChemistryPassport } from '@/lib/chemistryPassport'
import { edgeSecret, sameSecret, bindEdgeSession, edgeAccountAllowlisted } from '@/lib/edgeAuth'
const headers = { 'Cache-Control': 'no-store' }
const validId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 128 && !/[\s\u0000-\u001f]/.test(v)
const deny = () => NextResponse.json({ active: false }, { headers })

export async function POST(request: NextRequest) {
  const key = edgeSecret()
  if (!key) return NextResponse.json({ error: 'Not found' }, { status: 404, headers })
  if (!sameSecret(request.headers.get('authorization') || '', 'Bearer ' + key)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers })
  }
  const b = await request.json().catch(() => null)
  if (!b || !validId(b.userId) || !Number.isSafeInteger(b.version) || b.version < 0 ||
    typeof b.sessionBinding !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(b.sessionBinding) ||
    (b.peerId !== undefined && (!validId(b.peerId) || b.peerId === b.userId))) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers })
  }
  if (!edgeAccountAllowlisted(b.userId) || (b.peerId !== undefined && !edgeAccountAllowlisted(b.peerId))) return deny()
  try {
    const result = await prisma.$transaction(async tx => {
      const user = await tx.user.findUnique({ where: { id: b.userId }, select: {
        moderationStatus: true, moderationVersion: true, adultConfirmedAt: true,
        chemistryIntent: true, chemistryStyle: true, chemistryInterests: true,
        sessions: { where: { expiresAt: { gt: new Date() } }, select: { id: true, expiresAt: true }, take: 101 },
      } })
      if (!user || user.moderationStatus !== 'ACTIVE' || user.moderationVersion !== b.version || !user.adultConfirmedAt || user.sessions.length > 100) return null
      const session = user.sessions.find(s => sameSecret(bindEdgeSession(key, b.userId, s.id), b.sessionBinding))
      if (!session || session.expiresAt.getTime() <= Date.now()) return null
      const passport = parseChemistryPassport({ intent: user.chemistryIntent, style: user.chemistryStyle, interests: user.chemistryInterests })
      if (!passport) return null
      if (b.peerId !== undefined) {
        const blocked = await tx.block.findFirst({ where: { OR: [
          { blockerId: b.userId, blockedId: b.peerId }, { blockerId: b.peerId, blockedId: b.userId },
        ] }, select: { id: true } })
        if (blocked) return null
      }
      return { active: true, passport, sessionExpiresAt: session.expiresAt.getTime() }
    }, { isolationLevel: 'RepeatableRead' })
    return result ? NextResponse.json(result, { headers }) : deny()
  } catch { return NextResponse.json({ error: 'Unavailable' }, { status: 503, headers }) }
}
