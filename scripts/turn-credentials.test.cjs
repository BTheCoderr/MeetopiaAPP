const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const { createHmac } = require('node:crypto')
const exportsObj = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/turnCredentials.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: exportsObj, require, process })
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
