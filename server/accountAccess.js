// Authoritative account state is checked by the web API, not client claims.
async function accountAllowed(userId, version) {
  if (typeof userId !== 'string' || !Number.isSafeInteger(version) || version < 0 || !process.env.SOCKET_AUTH_SECRET) return false;
  try {
    const response = await fetch(new URL('/api/internal/signaling/account', process.env.WEB_APP_URL || 'https://meetopia-live.netlify.app'), {
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.SOCKET_AUTH_SECRET, 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, version }), signal: AbortSignal.timeout(5000), redirect: 'error',
    });
    return response.ok && (await response.json()).active === true;
  } catch { return false; }
}
module.exports = { accountAllowed };
