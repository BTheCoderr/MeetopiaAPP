'use strict'

const assert = require('node:assert/strict')
const { spawn, spawnSync } = require('node:child_process')
const { test } = require('node:test')
const path = require('node:path')

const script = path.join(__dirname, 'dev-preview-proxy.cjs')
const stagingApi = 'https://meetopia-stage-web-e25e.onrender.com'
const stagingSignal = 'https://meetopia-stage-signal-e25e.onrender.com'

function refuse(env) {
  const result = spawnSync(process.execPath, [script], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
  })
  assert.notEqual(result.status, 0)
}

test('preview proxy refuses production hosts', () => {
  refuse({
    PREVIEW_API_ORIGIN: 'https://meetopia-live.netlify.app',
    PREVIEW_SIGNAL_ORIGIN: stagingSignal,
    PREVIEW_PROXY_PORT: '0',
  })
  refuse({
    PREVIEW_API_ORIGIN: stagingApi,
    PREVIEW_SIGNAL_ORIGIN: 'https://meetopia-signaling-v2.onrender.com',
    PREVIEW_PROXY_PORT: '0',
  })
})

test('preview proxy allows only the local mobile preview', async () => {
  const child = spawn(process.execPath, [script], {
    env: {
      ...process.env,
      PREVIEW_API_ORIGIN: stagingApi,
      PREVIEW_SIGNAL_ORIGIN: stagingSignal,
      PREVIEW_PROXY_PORT: '3109',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout.on('data', chunk => { output += chunk })
  child.stderr.on('data', chunk => { output += chunk })
  try {
    const started = Date.now()
    while (!output.includes('3109')) {
      if (child.exitCode !== null) throw new Error(output || 'proxy exited')
      if (Date.now() - started > 5000) throw new Error(output || 'proxy did not start')
      await new Promise(resolve => setTimeout(resolve, 40))
    }

    const allowed = await fetch('http://127.0.0.1:3109/api/auth/account', {
      method: 'OPTIONS',
      headers: { Origin: 'http://127.0.0.1:8082', 'Access-Control-Request-Method': 'DELETE' },
    })
    assert.equal(allowed.status, 204)
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://127.0.0.1:8082')
    assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true')

    const blocked = await fetch('http://127.0.0.1:3109/api/auth/account', {
      method: 'OPTIONS',
      headers: { Origin: 'https://meetopia-live.netlify.app', 'Access-Control-Request-Method': 'DELETE' },
    })
    assert.equal(blocked.status, 403)
    assert.equal(blocked.headers.get('access-control-allow-origin'), null)
  } finally {
    child.kill('SIGTERM')
  }
})
