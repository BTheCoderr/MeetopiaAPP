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

const stage = { MEETOPIA_DEPLOY_ENV:'staging', MEETOPIA_STAGING_DB_PROVIDER:'render', EDGE_AUTH_ENABLED:'true', EDGE_PILOT_TURN_APPROVED:'true', EDGE_PILOT_TURN_MODE:'static', EDGE_PILOT_USER_IDS:'alpha,beta', TURN_URLS:env.TURN_URLS, TURN_STATIC_USERNAME:'test-relay', TURN_STATIC_CREDENTIAL:'not-a-real-password' }
test('static relay is restricted to two explicitly approved staging accounts', () => {
  const result = issueTurnCredentials('alpha', stage)
  assert.equal(result.expiresAt, null)
  assert.equal(result.iceServers[0].credential, stage.TURN_STATIC_CREDENTIAL)
  assert.equal(issueTurnCredentials('beta', stage).iceServers[0].username, 'test-relay')
  for (const bad of [{MEETOPIA_DEPLOY_ENV:'production'}, {EDGE_PILOT_TURN_APPROVED:'false'}, {EDGE_PILOT_USER_IDS:'alpha,alpha'}, {EDGE_PILOT_USER_IDS:'alpha,beta,gamma'}, {EDGE_AUTH_ENABLED:'false'}, {TURN_STATIC_CREDENTIAL:''}, {TURN_SHARED_SECRET:'mixed'}, {EDGE_AUTH_SECRET:stage.TURN_STATIC_CREDENTIAL}]) assert.equal(issueTurnCredentials('alpha', {...stage,...bad}), null)
  assert.equal(issueTurnCredentials('other', stage), null)
  assert.equal(issueTurnCredentials('alpha', {...env, MEETOPIA_DEPLOY_ENV:'staging'}), null)
  const shared = {...stage,...env,EDGE_PILOT_TURN_MODE:'shared',TURN_STATIC_USERNAME:undefined,TURN_STATIC_CREDENTIAL:undefined}
  assert.ok(issueTurnCredentials('alpha',shared).expiresAt > Date.now())
  assert.equal(issueTurnCredentials('other',shared),null)
})

test('Cloudflare relay uses a pinned server API and returns only temporary TURN credentials', async () => {
  const {issueCloudflareTurnCredentials} = exportsObj
  const config = {...stage, EDGE_PILOT_TURN_MODE:'cloudflare', TURN_URLS:undefined, TURN_STATIC_USERNAME:undefined, TURN_STATIC_CREDENTIAL:undefined, CLOUDFLARE_TURN_KEY_ID:'fixture-key-id-123456', CLOUDFLARE_TURN_KEY_API_TOKEN:'fixture-server-token-1234567890'}
  let calls = 0
  const request = async (url,options) => {
    calls++
    assert.equal(url,'https://rtc.live.cloudflare.com/v1/turn/keys/fixture-key-id-123456/credentials/generate-ice-servers')
    assert.equal(options.headers.Authorization,'Bearer '+config.CLOUDFLARE_TURN_KEY_API_TOKEN)
    assert.equal(JSON.parse(options.body).ttl,900)
    assert.equal(options.redirect,'error')
    return {ok:true,json:async()=>({iceServers:[{urls:['stun:stun.cloudflare.com:3478']},{urls:['turn:turn.cloudflare.com:3478?transport=udp','turn:other.example.invalid:3478'],username:'temporary-user',credential:'temporary-password'}]})}
  }
  const result = await issueCloudflareTurnCredentials('alpha',config,request,1800000000000)
  assert.equal(result.expiresAt,1800000900000)
  assert.equal(result.iceServers[0].urls.length,1)
  assert.equal(result.iceServers[0].credential,'temporary-password')
  assert.ok(!JSON.stringify(result).includes(config.CLOUDFLARE_TURN_KEY_API_TOKEN))
  for(const [id,bad] of [['gamma',{}],['alpha',{MEETOPIA_DEPLOY_ENV:'production'}],['alpha',{EDGE_PILOT_TURN_APPROVED:'false'}],['alpha',{TURN_SHARED_SECRET:'mixed'}],['alpha',{CLOUDFLARE_TURN_KEY_ID:'../bad'}]]) assert.equal(await issueCloudflareTurnCredentials(id,{...config,...bad},request),null)
  assert.equal(calls,1)
  assert.equal(await issueCloudflareTurnCredentials('alpha',config,async()=>({ok:false})),null)
  assert.equal(await issueCloudflareTurnCredentials('alpha',config,async()=>{throw Error('network')}),null)
  assert.equal(await issueCloudflareTurnCredentials('alpha',config,async()=>({ok:true,json:async()=>({iceServers:[{urls:['turn:other.invalid:3478'],username:'x',credential:'y'}]})})),null)
})
