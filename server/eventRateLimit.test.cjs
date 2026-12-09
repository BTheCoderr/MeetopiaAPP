const test = require('node:test');
const assert = require('node:assert/strict');
const { createEventLimiter, attachEventLimit } = require('./eventRateLimit');

test('allows up to the limit per window, then refuses until the window resets', () => {
  let t = 0;
  const allow = createEventLimiter({ limit: 3, windowMs: 1000, now: () => t });
  assert.deepEqual([allow(), allow(), allow(), allow()], [true, true, true, false]);
  t = 999; assert.equal(allow(), false);
  t = 1000; assert.equal(allow(), true);
});

test('a flooding socket is told once and disconnected; normal traffic passes', async () => {
  const events = []; let middleware; let disconnected = 0;
  const socket = { id: 's1', use: fn => { middleware = fn }, emit: (e) => events.push(e), disconnect: () => { disconnected++ } };
  attachEventLimit(socket, { limit: 2, windowMs: 60_000 });
  const passed = [];
  for (let i = 0; i < 5; i++) middleware(['x'], err => passed.push(err === undefined));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(passed, [true, true]);
  assert.deepEqual(events, ['rate-limited']);
  assert.equal(disconnected, 1);
});
