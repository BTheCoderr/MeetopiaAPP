const test = require('node:test')
const assert = require('node:assert/strict')
const { resolveSocketUrl } = require('./resolve-socket-url.cjs')
const live = 'https://meetopia-signaling-v2.onrender.com'
test('production uses the public endpoint instead of the redacted legacy secret', () => {
  assert.equal(resolveSocketUrl({CONTEXT:'production', NEXT_PUBLIC_SOCKET_URL:'****************com/', NEXT_PUBLIC_MEETOPIA_SIGNALING_URL:live}),live)
})
test('rejects redacted URL rather than bundling it', () => {
  assert.throws(() => resolveSocketUrl({NEXT_PUBLIC_SOCKET_URL:'****************com/'}), /Invalid/)
  assert.throws(() => resolveSocketUrl({NEXT_PUBLIC_SOCKET_URL:'https://******.com/'}), /Invalid/)
})
test('isolated staging ignores the production override', () => {
  const env = {MEETOPIA_DEPLOY_ENV:'staging',NEXT_PUBLIC_MEETOPIA_SIGNALING_URL:live,NEXT_PUBLIC_SOCKET_URL:'https://meetopia-staging.onrender.com/'}
  assert.equal(resolveSocketUrl(env),'https://meetopia-staging.onrender.com')
  assert.throws(()=>resolveSocketUrl({...env,NEXT_PUBLIC_SOCKET_URL:live}), /Refusing/)
})
test('production rejects wrong service and missing config', () => {
  assert.throws(()=>resolveSocketUrl({CONTEXT:'production',NEXT_PUBLIC_SOCKET_URL:'https://wrong.onrender.com'}), /approved/)
  assert.throws(()=>resolveSocketUrl({NETLIFY:'true'}), /Missing/)
})
test('local development and non-deploy CI still work', () => {
  assert.equal(resolveSocketUrl({NEXT_PUBLIC_SOCKET_URL:'http://localhost:3003'}),'http://localhost:3003')
  assert.equal(resolveSocketUrl({}),undefined)
})
