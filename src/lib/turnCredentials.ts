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

const ACCOUNT_ID = /^[a-zA-Z0-9_-]{1,80}$/

/** Empty or `*` admits every account the route has already authorized. A list stays a pilot allowlist. */
export function cloudflareTurnAccountAllowed(userId: string, env: NodeJS.ProcessEnv = process.env) {
  if (!ACCOUNT_ID.test(userId)) return false
  const raw = (env.CLOUDFLARE_TURN_USER_IDS || '').trim()
  if (raw === '' || raw === '*') return true
  const ids = raw.split(',').map(id => id.trim()).filter(Boolean)
  return ids.length === 2 && new Set(ids).size === 2 && ids.every(id => ACCOUNT_ID.test(id)) && ids.includes(userId)
}

/** Cloudflare key stays server-side; only short-lived relay credentials are returned. */
export async function issueCloudflareTurnCredentials(userId: string, env: NodeJS.ProcessEnv = process.env, request: typeof fetch = fetch, now = Date.now()) {
  const key = env.CLOUDFLARE_TURN_KEY_ID || ''
  const secret = env.CLOUDFLARE_TURN_KEY_API_TOKEN || ''
  if (env.MEETOPIA_TURN_PROVIDER !== 'cloudflare' || !cloudflareTurnAccountAllowed(userId, env) ||
      !/^[a-zA-Z0-9_-]{16,128}$/.test(key) || !/^[a-zA-Z0-9_-]{24,512}$/.test(secret) ||
      secret === env.SOCKET_AUTH_SECRET || secret === env.EDGE_AUTH_SECRET) return null
  const ttl = 900
  try {
    const response = await request('https://rtc.live.cloudflare.com/v1/turn/keys/' + key + '/credentials/generate-ice-servers', {
      method: 'POST', headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ttl}), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000)
    })
    if (!response.ok) return null
    const data = await response.json()
    if (!Array.isArray(data?.iceServers) || data.iceServers.length > 8) return null
    const iceServers: {urls:string[];username:string;credential:string}[] = []
    for (const entry of data.iceServers) {
      if (!entry || !Array.isArray(entry.urls) || typeof entry.username !== 'string' || typeof entry.credential !== 'string' ||
          !entry.username || !entry.credential || entry.username.length > 512 || entry.credential.length > 512 ||
          entry.credential === secret || entry.username === secret) continue
      const urls = entry.urls.filter((url: unknown): url is string => typeof url === 'string' && /^turns?:turn\.cloudflare\.com:(?:3478|5349|443|80)(?:\?transport=(?:udp|tcp))?$/.test(url))
      if (urls.length && urls.length <= 8) iceServers.push({urls, username:entry.username, credential:entry.credential})
    }
    return iceServers.length ? {expiresAt:now + ttl * 1000, iceServers} : null
  } catch { return null }
}
