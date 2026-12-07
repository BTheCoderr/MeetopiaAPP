import { timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'

export function isModerationAdmin(request: NextRequest) {
  const token = process.env.MODERATION_ADMIN_TOKEN?.trim()
  if (!token || token.length < 32) return false
  const header = request.headers.get('authorization') || ''
  const provided = Buffer.from(header.startsWith('Bearer ') ? header.slice(7) : '')
  const expected = Buffer.from(token)
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}
