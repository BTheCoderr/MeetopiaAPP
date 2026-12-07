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
    select: { id: true, reporterId: true, reportedUserId: true, reason: true, details: true, status: true, createdAt: true, updatedAt: true, reportedUser: { select: { moderationStatus: true } } },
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

// Account actions require an existing report, explicit reason and administrator token.
export async function POST(request: NextRequest) {
  if (!isModerationAdmin(request)) return respond({ error: 'Unauthorized' }, 401)
  const body = await request.json().catch(() => null)
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
  if (typeof body?.id !== 'string' || body.id.length > 128 || !['ACTIVE','SUSPENDED','BANNED'].includes(body.action) || reason.length < 5 || reason.length > 500) return respond({ error: 'Invalid account action' }, 400)
  try {
    const result = await prisma.$transaction(async tx => {
      const report = await tx.report.findUnique({ where: { id: body.id }, select: { id: true, reportedUserId: true } })
      if (!report) return 'missing'
      const user = await tx.user.findUnique({ where: { id: report.reportedUserId }, select: { moderationStatus: true, moderationVersion: true } })
      if (!user) return 'missing'
      if (user.moderationStatus === body.action) return 'unchanged'
      const changed = await tx.user.updateMany({ where: { id: report.reportedUserId, moderationVersion: user.moderationVersion }, data: { moderationStatus: body.action, moderationVersion: { increment: 1 } } })
      if (!changed.count) return 'conflict'
      await tx.moderationAction.create({ data: { userId: report.reportedUserId, reportId: report.id, previousStatus: user.moderationStatus, nextStatus: body.action, reason } })
      // Existing restricted cookies can only use password-confirmed deletion/signout.
      // On reinstatement invalidate every pre-restriction cookie.
      if (body.action === 'ACTIVE') await tx.session.deleteMany({ where: { userId: report.reportedUserId } })
      await tx.report.update({ where: { id: report.id }, data: { status: 'REVIEWED' } })
      return 'ok'
    })
    if (result === 'missing') return respond({ error: 'Report or account not found' }, 404)
    if (result === 'conflict') return respond({ error: 'Account state changed. Reload before retrying.' }, 409)
    return respond({ success: true, unchanged: result === 'unchanged' })
  } catch { return respond({ error: 'Account action could not be saved.' }, 503) }
}
