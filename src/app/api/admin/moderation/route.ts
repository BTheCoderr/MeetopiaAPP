import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isModerationAdmin } from '@/lib/moderationAdmin'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const respond = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })

export async function GET(request: NextRequest) {
  if (!isModerationAdmin(request)) return respond({ error: 'Unauthorized' }, 401)
  const status = request.nextUrl.searchParams.get('status') || 'PENDING'
  if (!['PENDING', 'REVIEWED', 'DISMISSED', 'ALL'].includes(status)) return respond({ error: 'Invalid status' }, 400)
  const reports = await prisma.report.findMany({
    where: status === 'ALL' ? {} : { status },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: 100,
    select: { id: true, reporterId: true, reportedUserId: true, reason: true, details: true, status: true, createdAt: true, updatedAt: true },
  })
  const pendingCount = await prisma.report.count({ where: { status: 'PENDING' } })
  return respond({ reports, pendingCount })
}

export async function PATCH(request: NextRequest) {
  if (!isModerationAdmin(request)) return respond({ error: 'Unauthorized' }, 401)
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== 'string' || body.id.length > 128 || !['REVIEWED', 'DISMISSED', 'PENDING'].includes(body.status)) return respond({ error: 'Invalid decision' }, 400)
  const updated = await prisma.report.updateMany({ where: { id: body.id }, data: { status: body.status } })
  if (!updated.count) return respond({ error: 'Report not found' }, 404)
  return respond({ success: true })
}
