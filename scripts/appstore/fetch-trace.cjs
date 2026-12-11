// Diagnostics preload for the screenshot run only: logs the signaling server's
// account checks (status, latency, body) without changing any build 18 code.
const orig = global.fetch
global.fetch = async (url, init) => {
  const u = String(url)
  if (!u.includes('/api/internal/signaling/account')) return orig(url, init)
  const t = Date.now()
  try {
    const r = await orig(url, init)
    const text = await r.clone().text().catch(() => '')
    console.log('[trace] account', r.status, Date.now() - t + 'ms', text.slice(0, 120), init?.body)
    return r
  } catch (e) {
    console.log('[trace] account ERROR', e?.name, e?.message, Date.now() - t + 'ms', init?.body)
    throw e
  }
}
