import { createHmac } from 'node:crypto'

// ExpressTURN and coturn support the timestamp:username shared-secret mechanism.
// No persistent provider secret is returned or used in a client bundle.
export function issueTurnCredentials(userId: string, env: NodeJS.ProcessEnv = process.env, now = Date.now()) {
  const urls = (env.TURN_URLS || '').split(',').map(s => s.trim()).filter(Boolean)
  const secret = env.TURN_SHARED_SECRET?.trim()
  const account = env.TURN_ACCOUNT_USERNAME?.trim()
  if (!secret || !account || !/^[a-zA-Z0-9_.-]{1,100}$/.test(account) || !urls.length || urls.length > 8 || urls.some(url => !/^turns?:[a-zA-Z0-9.-]+(?::[0-9]{1,5})?(?:\?transport=(?:udp|tcp))?$/.test(url))) return null
  // Round down issuance time to 5-minute buckets to avoid generating unlimited
  // distinct credentials on repeated calls. No email or raw user id in TURN logs.
  const expiresAt = (Math.floor(now / 300000) * 300 + 7200) * 1000
  const suffix = createHmac('sha256', secret).update(userId).digest('hex').slice(0, 16)
  const username = Math.floor(expiresAt / 1000) + ':' + account + '-' + suffix
  const credential = createHmac('sha1', secret).update(username).digest('base64')
  return { expiresAt, iceServers: [{ urls, username, credential }] }
}
