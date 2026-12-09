const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const { createHmac } = require('node:crypto')
const exportsObj = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/turnCredentials.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: exportsObj, require, process, AbortSignal, fetch })
const { issueTurnCredentials } = exportsObj
const env = { TURN_URLS: 'turn:relay.example.invalid:3478,turns:relay.example.invalid:5349?transport=tcp', TURN_ACCOUNT_USERNAME: 'ci-account', TURN_SHARED_SECRET: 'ci-only-not-a-real-secret' }
test('missing or invalid relay configuration fails closed', () => {
  assert.equal(issueTurnCredentials('a', {}), null)
  assert.equal(issueTurnCredentials('a', {...env, TURN_URLS: 'https://example.invalid'}), null)
  assert.equal(issueTurnCredentials('a', {...env, TURN_ACCOUNT_USERNAME: 'a:b'}), null)
})
test('temporary credential is HMAC-signed, expires and omits raw account identity', () => {
  const now = 1800000000000
  const result = issueTurnCredentials('private-user-id',env,now)
  assert.ok(result.expiresAt > now && result.expiresAt <= now + 7200000)
  const server = result.iceServers[0]
  assert.equal(server.urls.length,2)
  assert.ok(server.username.startsWith(Math.floor(result.expiresAt / 1000)+':ci-account-'))
  assert.ok(!server.username.includes('private-user-id'))
  assert.equal(server.credential,createHmac('sha1',env.TURN_SHARED_SECRET).update(server.username).digest('base64'))
  assert.ok(!JSON.stringify(result).includes(env.TURN_SHARED_SECRET))
  assert.equal(issueTurnCredentials('private-user-id',env,now+1000).iceServers[0].credential,server.credential)
  assert.notEqual(issueTurnCredentials('different-user',env,now).iceServers[0].credential,server.credential)
})

const staticEnv = { TURN_URLS: 'turn:relay.example.invalid:3478,turn:relay.example.invalid:3478?transport=tcp', TURN_STATIC_USERNAME: '000000000000', TURN_STATIC_CREDENTIAL: 'ci-only-static+value/=' }
test('static fallback is used only when no shared secret is configured', () => {
  const result = issueTurnCredentials('user', staticEnv, 1800000000000)
  assert.equal(result.mode, 'static')
  // Compare as JSON: objects built inside the vm context have a different prototype.
  assert.equal(JSON.stringify(result.iceServers), JSON.stringify([{ urls: staticEnv.TURN_URLS.split(','), username: '000000000000', credential: 'ci-only-static+value/=' }]))
  assert.equal(issueTurnCredentials('user', { ...env, ...staticEnv }, 1800000000000).mode, 'temporary')
})
test('static fallback fails closed on missing, malformed or unsafe values', () => {
  assert.equal(issueTurnCredentials('user', { ...staticEnv, TURN_STATIC_CREDENTIAL: '' }), null)
  assert.equal(issueTurnCredentials('user', { ...staticEnv, TURN_STATIC_USERNAME: undefined }), null)
  assert.equal(issueTurnCredentials('user', { ...staticEnv, TURN_STATIC_CREDENTIAL: 'has space' }), null)
  assert.equal(issueTurnCredentials('user', { ...staticEnv, TURN_URLS: 'https://example.invalid' }), null)
  assert.equal(issueTurnCredentials('user', { ...staticEnv, TURN_SHARED_SECRET: 'set', TURN_ACCOUNT_USERNAME: 'a:b' }), null)
})

const { issueCloudflareTurnCredentials } = exportsObj
const cfEnv = { CLOUDFLARE_TURN_KEY_ID: '0123456789abcdef0123456789abcdef', CLOUDFLARE_TURN_KEY_API_TOKEN: 'ci_only_not_a_real_token_0123456789' }
const cfReply = (status, body) => { const calls = []; const fn = async (url, init) => { calls.push({ url, init }); return { ok: status < 400, json: async () => body } }; fn.calls = calls; return fn }

test('cloudflare: not configured or malformed config is skipped without a network call', async () => {
  const f = cfReply(200, {})
  assert.equal(await issueCloudflareTurnCredentials({}, f), null)
  assert.equal(await issueCloudflareTurnCredentials({ ...cfEnv, CLOUDFLARE_TURN_KEY_ID: '../x' }, f), null)
  assert.equal(f.calls.length, 0)
})

test('cloudflare: exchanges the server token for short-lived TURN credentials', async () => {
  const f = cfReply(200, { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:5349?transport=tcp'], username: 'short-user', credential: 'short-cred' }] })
  const now = 1800000000000
  const r = await issueCloudflareTurnCredentials(cfEnv, f, now)
  assert.equal(r.mode, 'cloudflare')
  assert.equal(r.expiresAt, now + 7200000)
  assert.equal(JSON.stringify(r.iceServers[0].urls), JSON.stringify(['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:5349?transport=tcp']))
  assert.equal(r.iceServers[0].username, 'short-user')
  assert.ok(!JSON.stringify(r).includes(cfEnv.CLOUDFLARE_TURN_KEY_API_TOKEN))
  assert.equal(f.calls[0].url, 'https://rtc.live.cloudflare.com/v1/turn/keys/0123456789abcdef0123456789abcdef/credentials/generate-ice-servers')
  assert.equal(f.calls[0].init.headers.Authorization, 'Bearer ' + cfEnv.CLOUDFLARE_TURN_KEY_API_TOKEN)
  assert.equal(JSON.parse(f.calls[0].init.body).ttl, 7200)
})

test('cloudflare: errors and unusable replies return null so the route falls back', async () => {
  assert.equal(await issueCloudflareTurnCredentials(cfEnv, cfReply(401, {})), null)
  assert.equal(await issueCloudflareTurnCredentials(cfEnv, cfReply(200, { iceServers: [{ urls: ['stun:x.example:3478'], username: 'u', credential: 'c' }] })), null)
  assert.equal(await issueCloudflareTurnCredentials(cfEnv, async () => { throw new Error('down') }), null)
})
