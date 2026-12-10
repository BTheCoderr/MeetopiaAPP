import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { notifyModerator } from '@/lib/reportNotification'
import { getSession } from '@/lib/auth/session'

export async function POST(request: NextRequest) {
  try {
    const sessionId = request.cookies.get('meetopia_session')?.value
    if (!sessionId) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const session = await getSession(sessionId)
    if (!session) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    const { reportedUserId, reason, details } = body || {}
    if (typeof reportedUserId !== 'string' || !reportedUserId.trim() ||
        reportedUserId === session.userId ||
        typeof reason !== 'string' || !reason.trim() || reason.length > 120 ||
        (details != null && (typeof details !== 'string' || details.length > 2000))) {
      return NextResponse.json({ error: 'Invalid report' }, { status: 400 })
    }
    const reportedAccount = await prisma.user.findUnique({
      where: { id: reportedUserId }, select: { id: true },
    })
    if (!reportedAccount) {
      return NextResponse.json({ error: 'Reported account not found' }, { status: 404 })
    }

    const recent = await prisma.report.count({ where: { reporterId: session.userId, createdAt: { gt: new Date(Date.now() - 3600000) } } })
    if (recent >= 20) return NextResponse.json({ error: 'Report limit reached. If you need urgent help, leave and block the person, or contact support.' }, { status: 429 })

    const report = await prisma.report.create({
      data: {
        reporterId: session.userId,
        reportedUserId,
        reason: reason.trim(),
        details: typeof details === 'string' ? details.trim() : undefined,
        status: 'PENDING',
      },
    })

    // Await the optional alert so serverless execution cannot silently drop it.
    // A failed email does not undo a successfully stored report.
    if (process.env.REPORT_EMAIL_ENABLED === 'true' && !(await notifyModerator(report.id))) {
      console.warn('Moderator alert not delivered for report', report.id)
    }
    return NextResponse.json({ success: true, report })
  } catch (error) {
    console.error('Error creating report:', error)
    return NextResponse.json({ error: 'Failed to submit report' }, { status: 500 })
  }
}
