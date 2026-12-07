import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
const headers = { 'Cache-Control': 'no-store' }
export async function POST(request: NextRequest) {
  const secret = process.env.SOCKET_AUTH_SECRET || ''
  const supplied = Buffer.from((request.headers.get('authorization') || '').replace(/^Bearer /, ''))
  const expected = Buffer.from(secret)
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers })
  const body = await request.json().catch(() => null)
  if (typeof body?.userId !== 'string' || body.userId.length > 128 || !Number.isSafeInteger(body.version) || body.version < 0) return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers })
  const user = await prisma.user.findUnique({ where: { id: body.userId }, select: { moderationStatus: true, moderationVersion: true } })
  return NextResponse.json({ active: user?.moderationStatus === 'ACTIVE' && user.moderationVersion === body.version }, { headers })
}
