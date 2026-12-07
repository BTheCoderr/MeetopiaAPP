'use strict'

// Local-only bridge so the Expo web preview on 127.0.0.1:8082 can sign in
// against isolated staging. It never listens on a public interface and it
// refuses production hosts. Production CORS is unchanged.

const http = require('node:http')
const https = require('node:https')
const { URL } = require('node:url')

const API = new URL(process.env.PREVIEW_API_ORIGIN || 'https://meetopia-stage-web-e25e.onrender.com')
const SIGNAL = new URL(process.env.PREVIEW_SIGNAL_ORIGIN || 'https://meetopia-stage-signal-e25e.onrender.com')
const PORT = Number(process.env.PREVIEW_PROXY_PORT || 3099)
const ALLOWED = new Set([
  'http://127.0.0.1:8082',
  'http://localhost:8082',
])

function assertStaging(target, label) {
  const host = target.hostname
  const blocked = host === 'meetopia-live.netlify.app' ||
    host === 'meeetopia.netlify.app' ||
    host === 'meetopia-signaling-v2.onrender.com' ||
    !host.startsWith('meetopia-stage-')
  if (target.protocol !== 'https:' || blocked) {
    throw new Error(`${label} proxy target is not an isolated staging host.`)
  }
}

assertStaging(API, 'API')
assertStaging(SIGNAL, 'Signaling')

function rewriteCookie(cookie) {
  const parts = String(cookie)
    .split(';')
    .map(part => part.trim())
    .filter(part => part && !/^Domain=/i.test(part) && !/^Secure$/i.test(part) && !/^SameSite=/i.test(part))
  parts.push('SameSite=Lax')
  return parts.join('; ')
}

function cors(origin) {
  if (!origin || !ALLOWED.has(origin)) return null
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'accept, content-type, authorization',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    vary: 'Origin',
  }
}

function targetFor(url) {
  return url.startsWith('/socket.io') ? SIGNAL : API
}

function proxyRequest(req, res) {
  const origin = req.headers.origin
  const allow = cors(origin)
  if (req.method === 'OPTIONS') {
    if (!allow) {
      res.writeHead(403)
      res.end()
      return
    }
    res.writeHead(204, allow)
    res.end()
    return
  }

  const target = targetFor(req.url || '/')
  const headers = { ...req.headers, host: target.host }
  delete headers.origin
  delete headers.referer

  const upstream = https.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: 443,
    path: req.url,
    method: req.method,
    headers,
  }, up => {
    const outgoing = { ...up.headers }
    delete outgoing['access-control-allow-origin']
    delete outgoing['access-control-allow-credentials']
    if (Array.isArray(up.headers['set-cookie'])) {
      outgoing['set-cookie'] = up.headers['set-cookie'].map(rewriteCookie)
    }
    if (allow) Object.assign(outgoing, allow)
    res.writeHead(up.statusCode || 502, outgoing)
    up.pipe(res)
  })

  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502)
    res.end()
  })
  req.pipe(upstream)
}

function pipeUpgrade(req, socket, head) {
  const target = targetFor(req.url || '/')
  const headers = { ...req.headers, host: target.host }
  const upstream = https.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: 443,
    path: req.url,
    method: req.method,
    headers,
  })
  upstream.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
    const lines = [`HTTP/1.1 ${proxyRes.statusCode} ${proxyRes.statusMessage || ''}`]
    for (const [key, value] of Object.entries(proxyRes.headers)) {
      const values = Array.isArray(value) ? value : [value]
      values.forEach(item => { if (item) lines.push(`${key}: ${item}`) })
    }
    socket.write(`${lines.join('\r\n')}\r\n\r\n`)
    if (proxyHead.length) socket.write(proxyHead)
    if (head.length) proxySocket.write(head)
    proxySocket.pipe(socket)
    socket.pipe(proxySocket)
  })
  upstream.on('error', () => socket.destroy())
  upstream.end()
}

const server = http.createServer(proxyRequest)
server.on('upgrade', pipeUpgrade)
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Meetopia preview proxy on http://127.0.0.1:${PORT}`)
})
