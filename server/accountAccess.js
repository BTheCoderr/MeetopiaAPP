// Authoritative account state is checked by the web API, not client claims.
// accountState() distinguishes an explicit answer ('active' | 'restricted')
// from 'unknown' (timeout, network or server error) so a live call can retry
// once instead of ending on a single transient failure.
async function accountState(userId, version) {
  if (typeof userId !== 'string' || !Number.isSafeInteger(version) || version < 0 || !process.env.SOCKET_AUTH_SECRET) return 'restricted';
  try {
    const response = await fetch(new URL('/api/internal/signaling/account', process.env.WEB_APP_URL || 'https://meetopia-live.netlify.app'), {
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.SOCKET_AUTH_SECRET, 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, version }), signal: AbortSignal.timeout(5000), redirect: 'error',
    });
    if (!response.ok) return 'unknown';
    return (await response.json()).active === true ? 'active' : 'restricted';
  } catch { return 'unknown'; }
}

// Fail closed: only an explicit 'active' admits a new connection.
async function accountAllowed(userId, version) {
  return (await accountState(userId, version)) === 'active';
}

module.exports = { accountAllowed, accountState };
