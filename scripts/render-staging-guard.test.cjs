'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { assertBranchMode, assertRenderStagingDatabase, assertRenderStagingWeb, assertRenderStagingSignaling } = require('./render-staging-guard.cjs')
const db = 'postgresql://stage:fake@dpg-dc2ssq40916s73b2dgg0-a:5432/meetopia_staging_db'
const base = { MEETOPIA_DEPLOY_ENV: 'staging', MEETOPIA_STAGING_DB_PROVIDER: 'render',
  DATABASE_URL: db, DATABASE_URL_UNPOOLED: db,
  SOCKET_AUTH_SECRET: 'x'.repeat(40) }
const web = 'https://meetopia-stage-web-test.onrender.com'
const signaling = 'https://meetopia-stage-signal-test.onrender.com'
const webEnv = { ...base, MEETOPIA_STAGING_WEB_URL: web, NEXT_PUBLIC_APP_URL: web,
  NEXT_PUBLIC_SITE_URL: web, NEXT_PUBLIC_SOCKET_URL: signaling, RENDER_EXTERNAL_URL: web }
test('only the dedicated database and hosts are accepted', () => {
  assert.doesNotThrow(() => assertRenderStagingWeb(webEnv))
  assert.doesNotThrow(() => assertRenderStagingSignaling({ ...base, WEB_APP_URL: web, CORS_ORIGINS: web, RENDER_EXTERNAL_URL: signaling }))
  assert.throws(() => assertRenderStagingDatabase({ ...base, MEETOPIA_DATABASE_URL: 'postgresql://postgres:fake@db.irdacfchqzbbfvwclinh.supabase.co/postgres' }))
  assert.throws(() => assertRenderStagingDatabase({ ...base, DATABASE_URL_UNPOOLED: db.replace('meetopia_staging_db', 'postgres') }))
  assert.throws(() => assertRenderStagingWeb({ ...webEnv, NEXT_PUBLIC_SOCKET_URL: 'https://meetopia-signaling-v2.onrender.com' }))
  assert.throws(() => assertRenderStagingSignaling({ ...base, WEB_APP_URL: web, CORS_ORIGINS: web + ',https://meetopia-live.netlify.app', RENDER_EXTERNAL_URL: signaling }))
  assert.throws(() => assertRenderStagingSignaling({ ...base, WEB_APP_URL: web, CORS_ORIGINS: web, RENDER_EXTERNAL_URL: signaling, SUPABASE_URL: 'https://example.supabase.co' }))
  assert.throws(() => assertBranchMode({}))
})
test('CI exception is restricted to its disposable local database', () => {
  const local = 'postgresql://postgres:postgres@127.0.0.1:5432/meetopia'
  const ci = { MEETOPIA_DEPLOY_ENV: 'ci', MEETOPIA_DISPOSABLE_DB: 'yes', DATABASE_URL: local, DATABASE_URL_UNPOOLED: local }
  assert.equal(assertBranchMode(ci), 'ci')
  assert.throws(() => assertBranchMode({ ...ci, DATABASE_URL: db }))
})

test('staging TURN is disabled by default and accepts only explicit isolated pilot settings', () => {
  const stage = {...webEnv, EDGE_AUTH_ENABLED:'true', EDGE_AUTH_SECRET:'e'.repeat(40), EDGE_PILOT_USER_IDS:'alpha,beta', EDGE_PILOT_TURN_APPROVED:'true', EDGE_PILOT_TURN_MODE:'static', TURN_URLS:'turn:relay.example.invalid:3478', TURN_STATIC_USERNAME:'pilot', TURN_STATIC_CREDENTIAL:'fixture-password'}
  assert.doesNotThrow(() => assertRenderStagingWeb(stage))
  assert.doesNotThrow(() => assertRenderStagingWeb({...stage, EDGE_PILOT_TURN_MODE:'shared', TURN_STATIC_USERNAME:undefined, TURN_STATIC_CREDENTIAL:undefined, TURN_ACCOUNT_USERNAME:'pilot', TURN_SHARED_SECRET:'fixture-shared-secret'}))
  for (const bad of [{EDGE_PILOT_TURN_APPROVED:'false'}, {EDGE_PILOT_USER_IDS:'alpha'}, {EDGE_AUTH_SECRET:''}, {TURN_SHARED_SECRET:'mixed'}, {TURN_STATIC_CREDENTIAL:stage.SOCKET_AUTH_SECRET}, {TURN_URLS:'https://bad.invalid'}, {NEXT_PUBLIC_TURN_CREDENTIAL:'public'}, {EXPO_PUBLIC_TURN_PASSWORD:'public'}, {REPORT_EMAIL_ENABLED:'true'}, {DATABASE_URL:'postgresql://prod:fake@db.example.invalid/postgres'}]) assert.throws(() => assertRenderStagingWeb({...stage,...bad}))
  assert.throws(() => assertRenderStagingWeb({...webEnv, TURN_SHARED_SECRET:'unapproved'}))
})

test('Cloudflare TURN requires explicit staging approval and rejects mixed or public keys',()=>{
 const e={...webEnv,EDGE_AUTH_ENABLED:'true',EDGE_AUTH_SECRET:'e'.repeat(40),EDGE_PILOT_USER_IDS:'alpha,beta',EDGE_PILOT_TURN_APPROVED:'true',EDGE_PILOT_TURN_MODE:'cloudflare',CLOUDFLARE_TURN_KEY_ID:'fixture-key-id-123456',CLOUDFLARE_TURN_KEY_API_TOKEN:'fixture-server-token-1234567890'}
 assert.doesNotThrow(()=>assertRenderStagingWeb(e))
 for(const bad of [{CLOUDFLARE_TURN_KEY_API_TOKEN:''},{EDGE_PILOT_USER_IDS:'alpha'},{TURN_URLS:'turn:relay.example.invalid:3478'},{NEXT_PUBLIC_CLOUDFLARE_TURN_KEY_API_TOKEN:'public'},{EDGE_PILOT_TURN_APPROVED:'false'}]) assert.throws(()=>assertRenderStagingWeb({...e,...bad}))
})
