const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const { createHmac } = require('node:crypto')
const exportsObj = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/turnCredentials.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: exportsObj, require, process, AbortSignal })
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

test('Cloudflare relay is opt-in, short-lived, and open to every authorized account', async () => {
 const config={MEETOPIA_TURN_PROVIDER:'cloudflare',CLOUDFLARE_TURN_USER_IDS:'*',CLOUDFLARE_TURN_KEY_ID:'fixture-key-id-123456',CLOUDFLARE_TURN_KEY_API_TOKEN:'fixture-server-token-1234567890'}
 const pilot={...config,CLOUDFLARE_TURN_USER_IDS:'alpha,beta'}
 let calls=0
 const request=async(url,opts)=>{calls++;assert.equal(url,'https://rtc.live.cloudflare.com/v1/turn/keys/fixture-key-id-123456/credentials/generate-ice-servers');assert.equal(JSON.parse(opts.body).ttl,900);assert.equal(opts.redirect,'error');return {ok:true,json:async()=>({iceServers:[{urls:['turn:turn.cloudflare.com:3478?transport=udp'],username:'short-user',credential:'short-password'}]})}}
 const issue=exportsObj.issueCloudflareTurnCredentials
 assert.equal(exportsObj.cloudflareTurnAccountAllowed('gamma',pilot),false)
 assert.equal(exportsObj.cloudflareTurnAccountAllowed('gamma',config),true)
 assert.equal(exportsObj.cloudflareTurnAccountAllowed('gamma',{...config,CLOUDFLARE_TURN_USER_IDS:''}),true)
 assert.equal(await issue('gamma',pilot,request),null)
 assert.equal(await issue('alpha',{...config,MEETOPIA_TURN_PROVIDER:''},request),null)
 assert.equal(await issue('alpha',{...pilot,CLOUDFLARE_TURN_USER_IDS:'alpha,alpha'},request),null)
 const result=await issue('gamma',config,request,1800000000000)
 assert.equal(result.expiresAt,1800000900000)
 assert.equal(result.iceServers[0].credential,'short-password')
 assert.ok(!JSON.stringify(result).includes(config.CLOUDFLARE_TURN_KEY_API_TOKEN))
 assert.equal(calls,1)
 assert.equal(await issue('alpha',config,async()=>({ok:false})),null)
})
