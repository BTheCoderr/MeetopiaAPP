// Authoritative account state is checked by the web API, not client claims.
// accountState() distinguishes an explicit answer ('active' | 'restricted')
// from 'unknown' (timeout, network or server error) so a live call can retry
// once instead of ending on a single transient failure.
const INITIAL_ACCOUNT_CHECK_TIMEOUT_MS = 15000;
async function accountState(userId, version, timeoutMs = 5000) {
  if (typeof userId !== 'string' || !Number.isSafeInteger(version) || version < 0 || !process.env.SOCKET_AUTH_SECRET) return 'restricted';
  try {
    const response = await fetch(new URL('/api/internal/signaling/account', process.env.WEB_APP_URL || 'https://meetopia-live.netlify.app'), {
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.SOCKET_AUTH_SECRET, 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, version }), signal: AbortSignal.timeout(timeoutMs), redirect: 'error',
    });
    if (!response.ok) {
      if (timeoutMs === INITIAL_ACCOUNT_CHECK_TIMEOUT_MS) console.warn('[AccountAccess] initial gateway HTTP', response.status);
      return 'unknown';
    }
    return (await response.json()).active === true ? 'active' : 'restricted';
  } catch (error) {
    if (timeoutMs === INITIAL_ACCOUNT_CHECK_TIMEOUT_MS) console.warn('[AccountAccess] initial gateway failure', error?.name === 'TimeoutError' ? 'timeout' : 'network');
    return 'unknown';
  }
}

// Fail closed: only an explicit 'active' admits a new connection.
async function accountAllowed(userId, version) {
  const initial = await accountState(userId, version, INITIAL_ACCOUNT_CHECK_TIMEOUT_MS);
  // Only retry an unavailable gateway, never an explicit restriction.
  // Existing connected-account rechecks retain their five-second deadline.
  return initial === 'active' || (initial === 'unknown' && (await accountState(userId, version)) === 'active');
}

module.exports = { accountAllowed, accountState, INITIAL_ACCOUNT_CHECK_TIMEOUT_MS };
