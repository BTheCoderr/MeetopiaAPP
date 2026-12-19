const PRODUCTION_SOCKET_URL = 'https://meetopia-signaling-v2.onrender.com'

function resolveSocketUrl(env) {
  const staging = env.MEETOPIA_DEPLOY_ENV === 'staging'
  const production = env.MEETOPIA_DEPLOY_ENV === 'production' || env.CONTEXT === 'production'
  // The endpoint is public. The old Netlify secret variable can be masked in CLI builds.
  // Keep isolated staging on its original configuration, never the production override.
  const value = ((!staging && env.NEXT_PUBLIC_MEETOPIA_SIGNALING_URL) || env.NEXT_PUBLIC_SOCKET_URL || '').trim()
  if (!value) {
    if (env.NETLIFY === 'true' || production || staging) throw new Error('Missing public Meetopia signaling URL')
    return undefined
  }
  let url
  try { url = new URL(value) } catch { throw new Error('Invalid public Meetopia signaling URL') }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(local && !production && !staging && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      /[*%]/.test(url.hostname) || (!local && !/^[a-z0-9.-]+$/i.test(url.hostname))) {
    throw new Error('Invalid public Meetopia signaling URL')
  }
  if (production && !staging && url.origin !== PRODUCTION_SOCKET_URL) {
    throw new Error('Production Meetopia signaling URL does not match the approved Render service')
  }
  if (staging && url.origin === PRODUCTION_SOCKET_URL) throw new Error('Refusing production signaling in staging')
  return url.origin
}
module.exports = { resolveSocketUrl }
