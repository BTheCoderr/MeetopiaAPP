import { createHmac } from 'node:crypto'

const URL_PATTERN = /^turns?:[a-zA-Z0-9.-]+(?::[0-9]{1,5})?(?:\?transport=(?:udp|tcp))?$/
const STATIC_VALUE = /^[A-Za-z0-9_.:+/=-]{1,256}$/

// Two server-only modes, both returned only by the authenticated adult-account
// /api/auth/turn route (never NEXT_PUBLIC_ / EXPO_PUBLIC_ variables):
// 1. Shared-secret mode (preferred): ExpressTURN/coturn timestamp:username HMAC
//    credentials that expire, so a copied credential stops working.
// 2. Static fallback for relay plans without a shared secret (e.g. ExpressTURN
//    free): the long-term relay login is handed only to signed-in, 18+,
//    unrestricted members instead of being embedded in a public bundle.
export function issueTurnCredentials(userId: string, env: NodeJS.ProcessEnv = process.env, now = Date.now()) {
  const urls = (env.TURN_URLS || '').split(',').map(s => s.trim()).filter(Boolean)
  if (!urls.length || urls.length > 8 || urls.some(url => !URL_PATTERN.test(url))) return null
  // Round down issuance time to 5-minute buckets to avoid generating unlimited
  // distinct credentials on repeated calls. No email or raw user id in TURN logs.
  const expiresAt = (Math.floor(now / 300000) * 300 + 7200) * 1000

  const secret = env.TURN_SHARED_SECRET?.trim()
  const account = env.TURN_ACCOUNT_USERNAME?.trim()
  if (secret) {
    if (!account || !/^[a-zA-Z0-9_.-]{1,100}$/.test(account)) return null
    const suffix = createHmac('sha256', secret).update(userId).digest('hex').slice(0, 16)
    const username = Math.floor(expiresAt / 1000) + ':' + account + '-' + suffix
    const credential = createHmac('sha1', secret).update(username).digest('base64')
    return { expiresAt, mode: 'temporary' as const, iceServers: [{ urls, username, credential }] }
  }

  const staticUsername = env.TURN_STATIC_USERNAME?.trim()
  const staticCredential = env.TURN_STATIC_CREDENTIAL?.trim()
  if (!staticUsername || !staticCredential || !STATIC_VALUE.test(staticUsername) || !STATIC_VALUE.test(staticCredential)) return null
  return { expiresAt, mode: 'static' as const, iceServers: [{ urls, username: staticUsername, credential: staticCredential }] }
}
