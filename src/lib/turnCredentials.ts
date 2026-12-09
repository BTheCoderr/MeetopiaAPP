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

// 3. Cloudflare Realtime TURN (preferred when configured): the server exchanges
//    a server-only API token for short-lived credentials on every request, so
//    nothing long-lived ever reaches a client. Falls back to modes 1/2 above if
//    Cloudflare is not configured or the request fails.
const CF_KEY_ID = /^[a-f0-9]{32}$/
const CF_TOKEN = /^[A-Za-z0-9_-]{20,256}$/
const CF_TTL_SECONDS = 7200
type IceServer = { urls: string[]; username: string; credential: string }

export async function issueCloudflareTurnCredentials(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
  now = Date.now(),
) {
  const keyId = env.CLOUDFLARE_TURN_KEY_ID?.trim()
  const token = env.CLOUDFLARE_TURN_KEY_API_TOKEN?.trim()
  if (!keyId || !token || !CF_KEY_ID.test(keyId) || !CF_TOKEN.test(token)) return null
  try {
    const response = await fetchImpl(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: CF_TTL_SECONDS }),
      signal: AbortSignal.timeout(4000),
      redirect: 'error',
      cache: 'no-store',
    })
    if (!response.ok) return null
    const body = await response.json() as { iceServers?: unknown }
    const list = Array.isArray(body.iceServers) ? body.iceServers : body.iceServers ? [body.iceServers] : []
    const iceServers: IceServer[] = []
    for (const entry of list as Array<Record<string, unknown>>) {
      const raw = Array.isArray(entry?.urls) ? entry.urls : typeof entry?.urls === 'string' ? [entry.urls] : []
      // Keep TURN relays only (clients add STUN themselves) and drop port 53,
      // which browsers block and which only causes ICE timeouts.
      const urls = raw.filter((u): u is string => typeof u === 'string' && URL_PATTERN.test(u) && !/:53(\?|$)/.test(u))
      if (!urls.length || typeof entry.username !== 'string' || typeof entry.credential !== 'string') continue
      if (!entry.username || !entry.credential || entry.username.length > 512 || entry.credential.length > 512) continue
      iceServers.push({ urls: urls.slice(0, 8), username: entry.username, credential: entry.credential })
    }
    if (!iceServers.length) return null
    return { expiresAt: now + CF_TTL_SECONDS * 1000, mode: 'cloudflare' as const, iceServers }
  } catch {
    return null
  }
}
