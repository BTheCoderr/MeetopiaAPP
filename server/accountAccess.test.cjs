const test = require('node:test');
const assert = require('node:assert/strict');
const { accountState, accountAllowed } = require('./accountAccess');

const withFetch = async (impl, fn) => {
  const saved = global.fetch; const secret = process.env.SOCKET_AUTH_SECRET;
  global.fetch = impl; process.env.SOCKET_AUTH_SECRET = 'x'.repeat(32);
  try { await fn(); } finally { global.fetch = saved; process.env.SOCKET_AUTH_SECRET = secret; }
};
const reply = (status, body) => async () => ({ ok: status < 400, json: async () => body });

test('explicit answers from the web API', async () => {
  await withFetch(reply(200, { active: true }), async () => assert.equal(await accountState('u', 1), 'active'));
  await withFetch(reply(200, { active: false }), async () => assert.equal(await accountState('u', 1), 'restricted'));
});

test('server errors and network failures are unknown, and never admit a new connection', async () => {
  await withFetch(reply(503, {}), async () => {
    assert.equal(await accountState('u', 1), 'unknown');
    assert.equal(await accountAllowed('u', 1), false);
  });
  await withFetch(async () => { throw new Error('network') }, async () => {
    assert.equal(await accountState('u', 1), 'unknown');
    assert.equal(await accountAllowed('u', 1), false);
  });
});

test('invalid input or missing secret is restricted', async () => {
  assert.equal(await accountState(null, 1), 'restricted');
  await withFetch(reply(200, { active: true }), async () => assert.equal(await accountState('u', -1), 'restricted'));
});
