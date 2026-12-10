import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth/session'
import { createSocketToken } from '@/lib/socketToken'
import { parseChemistryPassport } from '@/lib/chemistryPassport'

export async function GET(request: NextRequest) {
  try {
    const sessionId = request.cookies.get('meetopia_session')?.value
    if (!sessionId) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const session = await getSession(sessionId)
    if (!session) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        moderationStatus: true,
        moderationVersion: true,
        displayName: true,
        username: true,
        adultConfirmedAt: true,
        chemistryIntent: true,
        chemistryStyle: true,
        chemistryInterests: true,
        blocksMade: { select: { blockedId: true } },
      },
    })

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    if (user.moderationStatus !== 'ACTIVE') return NextResponse.json({ error: 'Account restricted' }, { status: 403 })

    if (!process.env.SOCKET_AUTH_SECRET) {
      console.error('Socket token error: SOCKET_AUTH_SECRET is not configured')
      return NextResponse.json(
        { error: 'Meetopia video authentication is not configured.' },
        { status: 503 },
      )
    }

    return NextResponse.json({
      token: createSocketToken({
        sub: user.id,
        accountVersion: user.moderationVersion,
        displayName: user.displayName || user.username,
        adultConfirmed: Boolean(user.adultConfirmedAt),
        blocked: user.blocksMade.map(block => block.blockedId),
        passport: parseChemistryPassport({ intent: user.chemistryIntent, style: user.chemistryStyle, interests: user.chemistryInterests }),
      }),
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Socket token error:', error)
    return NextResponse.json(
      { error: 'Could not verify your Meetopia session for video. Please sign in again.' },
      { status: 500 },
    )
  }
}
