import { createHmac } from 'node:crypto'

// ExpressTURN and coturn support the timestamp:username shared-secret mechanism.
// Shared-secret mode never returns the provider secret. Static mode is a restricted staging exception.
export function issueTurnCredentials(userId: string, env: NodeJS.ProcessEnv = process.env, now = Date.now()) {
  const urls = (env.TURN_URLS || '').split(',').map(s => s.trim()).filter(Boolean)
  if (!urls.length || urls.length > 8 || urls.some(url => !/^turns?:[a-zA-Z0-9.-]+(?::[0-9]{1,5})?(?:\?transport=(?:udp|tcp))?$/.test(url))) return null
  const staging = env.MEETOPIA_DEPLOY_ENV === 'staging'
  const staticMode = env.EDGE_PILOT_TURN_MODE === 'static'
  if (staging || staticMode) {
    const ids = (env.EDGE_PILOT_USER_IDS || '').split(',').map(id => id.trim()).filter(Boolean)
    if (!staging || env.MEETOPIA_STAGING_DB_PROVIDER !== 'render' ||
        env.EDGE_AUTH_ENABLED !== 'true' || env.EDGE_PILOT_TURN_APPROVED !== 'true' ||
        !['static', 'shared'].includes(env.EDGE_PILOT_TURN_MODE || '') ||
        ids.length !== 2 || new Set(ids).size !== 2 ||
        !ids.every(id => /^[a-zA-Z0-9_-]{1,80}$/.test(id)) || !ids.includes(userId)) return null
    if (staticMode) {
      const username = env.TURN_STATIC_USERNAME?.trim()
      const credential = env.TURN_STATIC_CREDENTIAL
      if (env.TURN_SHARED_SECRET || !username || !/^[a-zA-Z0-9_.@-]{1,100}$/.test(username) ||
          !credential || credential.length > 512 || !credential.trim() ||
          credential === env.SOCKET_AUTH_SECRET || credential === env.EDGE_AUTH_SECRET) return null
      // Static credentials do not expire; only approved disposable pilot accounts may receive them.
      return { expiresAt: null, iceServers: [{ urls, username, credential }] }
    }
    if (env.TURN_STATIC_USERNAME || env.TURN_STATIC_CREDENTIAL) return null
  }
  const secret = env.TURN_SHARED_SECRET?.trim()
  const account = env.TURN_ACCOUNT_USERNAME?.trim()
  if (!secret || !account || !/^[a-zA-Z0-9_.-]{1,100}$/.test(account) || (staging && (secret === env.SOCKET_AUTH_SECRET || secret === env.EDGE_AUTH_SECRET))) return null
  // Round down issuance time to 5-minute buckets to avoid generating unlimited
  // distinct credentials on repeated calls. No email or raw user id in TURN logs.
  const expiresAt = (Math.floor(now / 300000) * 300 + 7200) * 1000
  const suffix = createHmac('sha256', secret).update(userId).digest('hex').slice(0, 16)
  const username = Math.floor(expiresAt / 1000) + ':' + account + '-' + suffix
  const credential = createHmac('sha1', secret).update(username).digest('base64')
  return { expiresAt, iceServers: [{ urls, username, credential }] }
}
