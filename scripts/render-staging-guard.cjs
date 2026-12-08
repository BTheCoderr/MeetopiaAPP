'use strict'

// Deliberately pinned to the newly provisioned, isolated free staging database.
// No live DB URL can satisfy this guard, even if supplied as a fallback.
const approvedDb = 'dpg-dc2ssq40916s73b2dgg0'
const approvedDbName = 'meetopia_staging_db'
const urlKeys = ['MEETOPIA_DATABASE_URL', 'DATABASE_URL', 'DATABASE_URL_UNPOOLED']

function assertBranchMode(env) {
  if (env.MEETOPIA_DEPLOY_ENV === 'ci' && env.MEETOPIA_DISPOSABLE_DB === 'yes') {
    const configured = urlKeys.filter(key => env[key])
    if (!env.DATABASE_URL || !env.DATABASE_URL_UNPOOLED ||
        configured.some(key => !/^postgresql:\/\/postgres:postgres@(?:localhost|127\.0\.0\.1):5432\/meetopia(?:\?|$)/.test(env[key]))) {
      throw new Error('CI mode requires disposable local PostgreSQL.')
    }
    return 'ci'
  }
  if (env.MEETOPIA_DEPLOY_ENV !== 'staging' || env.MEETOPIA_STAGING_DB_PROVIDER !== 'render') {
    throw new Error('This temporary branch is Render staging only; production deployment is forbidden.')
  }
  return 'staging'
}

function assertRenderStagingDatabase(env) {
  if (assertBranchMode(env) === 'ci') return
  if (!env.DATABASE_URL || !env.DATABASE_URL_UNPOOLED) {
    throw new Error('Render staging requires both database URLs.')
  }
  for (const key of urlKeys.filter(key => env[key])) {
    let parsed
    try { parsed = new URL(env[key]) } catch { throw new Error('Invalid staging database URL: ' + key) }
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol) ||
        ![approvedDb, approvedDb + '-a'].includes(parsed.hostname) ||
        parsed.pathname !== '/' + approvedDbName ||
        (parsed.port && parsed.port !== '5432') || !parsed.username || !parsed.password) {
      throw new Error('Refusing database URL outside the isolated Render staging database: ' + key)
    }
  }
}

function stageOrigin(value, kind) {
  let url
  try { url = new URL(value || '') } catch { throw new Error('Missing or invalid staging ' + kind + ' origin.') }
  const pattern = kind === 'web'
    ? /^meetopia-stage-web(?:-[a-z0-9-]+)?\.onrender\.com$/
    : /^meetopia-stage-signal(?:-[a-z0-9-]+)?\.onrender\.com$/
  if (url.protocol !== 'https:' || !pattern.test(url.hostname) || url.origin !== value) {
    throw new Error('Refusing non-staging ' + kind + ' origin.')
  }
  return url.origin
}

function assertStagingTurn(env) {
  if (Object.keys(env).some(key => /^(NEXT_PUBLIC_|EXPO_PUBLIC_).*TURN/i.test(key) && env[key])) {
    throw new Error('Temporary staging refuses public TURN configuration.')
  }
  const configured = ['TURN_URLS', 'TURN_ACCOUNT_USERNAME', 'TURN_SHARED_SECRET', 'TURN_STATIC_USERNAME', 'TURN_STATIC_CREDENTIAL', 'CLOUDFLARE_TURN_KEY_ID', 'CLOUDFLARE_TURN_KEY_API_TOKEN', 'EDGE_PILOT_TURN_MODE', 'EDGE_PILOT_TURN_APPROVED'].some(key => env[key])
  if (!configured) return
  const ids = (env.EDGE_PILOT_USER_IDS || '').split(',').map(id => id.trim()).filter(Boolean)
  if (env.EDGE_PILOT_TURN_APPROVED !== 'true' || env.EDGE_AUTH_ENABLED !== 'true' ||
      (env.EDGE_AUTH_SECRET || '').length < 32 || env.EDGE_AUTH_SECRET === env.SOCKET_AUTH_SECRET ||
      ids.length !== 2 || new Set(ids).size !== 2 || !ids.every(id => /^[a-zA-Z0-9_-]{1,80}$/.test(id))) {
    throw new Error('Staging TURN requires explicit approval and exactly two pilot accounts.')
  }
  if (env.EDGE_PILOT_TURN_MODE === 'cloudflare') {
    const secret = env.CLOUDFLARE_TURN_KEY_API_TOKEN || ''
    if (!/^[a-zA-Z0-9_-]{16,128}$/.test(env.CLOUDFLARE_TURN_KEY_ID || '') ||
        !/^[a-zA-Z0-9_-]{24,512}$/.test(secret) || secret === env.EDGE_AUTH_SECRET || secret === env.SOCKET_AUTH_SECRET ||
        ['TURN_URLS','TURN_ACCOUNT_USERNAME','TURN_SHARED_SECRET','TURN_STATIC_USERNAME','TURN_STATIC_CREDENTIAL'].some(key => env[key])) throw new Error('Invalid staging Cloudflare TURN configuration.')
    return
  }
  if (env.CLOUDFLARE_TURN_KEY_ID || env.CLOUDFLARE_TURN_KEY_API_TOKEN) throw new Error('Mixed staging TURN providers.')
  const urls = (env.TURN_URLS || '').split(',').map(url => url.trim()).filter(Boolean)
  if (!urls.length || urls.length > 8 || urls.some(url => !/^turns?:[a-zA-Z0-9.-]+(?::[0-9]{1,5})?(?:\?transport=(?:udp|tcp))?$/.test(url))) throw new Error('Invalid staging TURN URLs.')
  const distinct = value => Boolean(value && value.trim() && value !== env.SOCKET_AUTH_SECRET && value !== env.EDGE_AUTH_SECRET)
  if (env.EDGE_PILOT_TURN_MODE === 'static') {
    if (env.TURN_SHARED_SECRET || env.TURN_ACCOUNT_USERNAME || !/^[a-zA-Z0-9_.@-]{1,100}$/.test((env.TURN_STATIC_USERNAME || '').trim()) || !distinct(env.TURN_STATIC_CREDENTIAL) || env.TURN_STATIC_CREDENTIAL.length > 512) throw new Error('Invalid staging static TURN configuration.')
  } else if (env.EDGE_PILOT_TURN_MODE === 'shared') {
    if (env.TURN_STATIC_USERNAME || env.TURN_STATIC_CREDENTIAL || !/^[a-zA-Z0-9_.-]{1,100}$/.test((env.TURN_ACCOUNT_USERNAME || '').trim()) || !distinct(env.TURN_SHARED_SECRET?.trim())) throw new Error('Invalid staging shared TURN configuration.')
  } else throw new Error('Staging TURN requires an explicit authentication mode.')
}

function assertRenderStagingWeb(env) {
  if (assertBranchMode(env) === 'ci') return
  assertRenderStagingDatabase(env)
  // No real email or unverified provider credentials from the temporary stage.
  if (env.REPORT_EMAIL_ENABLED === 'true' || env.REPORT_NOTIFY_EMAIL || env.RESEND_API_KEY || env.SMTP2GO_API_KEY) throw new Error('Temporary staging refuses mail credentials.')
  assertStagingTurn(env)
  const web = stageOrigin(env.MEETOPIA_STAGING_WEB_URL, 'web')
  stageOrigin(env.NEXT_PUBLIC_SOCKET_URL, 'signal')
  if (env.RENDER_EXTERNAL_URL !== web || env.NEXT_PUBLIC_APP_URL !== web ||
      env.NEXT_PUBLIC_SITE_URL !== web || (env.SOCKET_AUTH_SECRET || '').length < 32) {
    throw new Error('Render staging web requires its own URLs and dedicated signing secret.')
  }
}

function assertRenderStagingSignaling(env) {
  if (assertBranchMode(env) === 'ci') return
  const web = stageOrigin(env.WEB_APP_URL, 'web')
  stageOrigin(env.RENDER_EXTERNAL_URL, 'signal')
  if (env.CORS_ORIGINS !== web || (env.SOCKET_AUTH_SECRET || '').length < 32 ||
      env.SUPABASE_URL || env.SUPABASE_SERVICE_ROLE_KEY ||
      env.RESEND_API_KEY || env.REPORT_NOTIFY_EMAIL) {
    throw new Error('Render staging signaling must not access production reports, credentials or email.')
  }
}

module.exports = { assertBranchMode, assertRenderStagingDatabase, assertRenderStagingWeb, assertRenderStagingSignaling }
