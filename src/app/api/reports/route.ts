import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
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

    const report = await prisma.report.create({
      data: {
        reporterId: session.userId,
        reportedUserId,
        reason: reason.trim(),
        details: typeof details === 'string' ? details.trim() : undefined,
        status: 'PENDING',
      },
    })

    return NextResponse.json({ success: true, report })
  } catch (error) {
    console.error('Error creating report:', error)
    return NextResponse.json({ error: 'Failed to submit report' }, { status: 500 })
  }
}
