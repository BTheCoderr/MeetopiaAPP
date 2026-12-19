import { createHmac, timingSafeEqual } from 'node:crypto'
import type { ChemistryPassport } from './chemistryPassport'

export function edgeSecret() {
  const key = process.env.EDGE_AUTH_SECRET
  const permitted = process.env.MEETOPIA_DEPLOY_ENV === 'staging' || (process.env.MEETOPIA_DEPLOY_ENV === 'production' && process.env.EDGE_PRODUCTION_PILOT_ENABLED === 'true')
  return permitted && process.env.EDGE_AUTH_ENABLED === 'true' &&
    key && key.length >= 32 && key !== process.env.SOCKET_AUTH_SECRET ? key : null
}

export function sameSecret(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

// Non-reusable as a login cookie. Domain separated from the token signature.
export function bindEdgeSession(key: string, userId: string, sessionId: string) {
  return createHmac('sha256', key).update(JSON.stringify(['meetopia-edge-session-v1', userId, sessionId])).digest('base64url')
}

export function issueEdgeToken(key: string, payload: {
  sub: string; accountVersion: number; sessionBinding: string; passport: ChemistryPassport; blocked: string[]
}, sessionExpiry: number, now = Date.now()) {
  const exp = Math.min(now + 5 * 60 * 1000, sessionExpiry)
  const body = Buffer.from(JSON.stringify({ ...payload, aud: process.env.MEETOPIA_DEPLOY_ENV === 'production' ? 'meetopia-edge-production' : 'meetopia-edge-staging', adultConfirmed: true, exp })).toString('base64url')
  return { token: body + '.' + createHmac('sha256', key).update(body).digest('base64url'), expiresAt: exp }
}

/** Explicit user-ID allowlist, empty or malformed config denies all access. */
export function edgeAccountAllowlisted(id: string) {
  const raw = (process.env.MEETOPIA_DEPLOY_ENV === 'production' ? process.env.EDGE_PRODUCTION_PILOT_USER_IDS : process.env.EDGE_PILOT_USER_IDS) || ''
  const ids = raw.split(',').map(value => value.trim()).filter(Boolean)
  return ids.length > 0 && ids.length <= 20 && ids.every(value => /^[a-zA-Z0-9_-]{1,80}$/.test(value)) &&
    new Set(ids).size === ids.length && ids.includes(id)
}
