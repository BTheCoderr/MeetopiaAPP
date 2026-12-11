'use strict'
// Screenshot-run helper (CI only). The local Next.js dev server can stall for
// several seconds under Simulator load, which makes the signaling server's
// 15-second account recheck time out. This gateway answers that one internal
// check directly from the database with the same rule as
// src/app/api/internal/signaling/account/route.ts (bearer secret, account
// ACTIVE, moderation version matches) and forwards every other request to the
// real web server unchanged.
const http = require('node:http')
const { timingSafeEqual } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
if (process.env.MEETOPIA_DISPOSABLE_DB !== 'yes') throw new Error('CI only')
const prisma = new PrismaClient()
const UPSTREAM = { host: '127.0.0.1', port: 3100 }
const SECRET = Buffer.from(process.env.SOCKET_AUTH_SECRET || '')

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api/internal/signaling/account') {
    let body = ''
    req.on('data', c => { body += c; if (body.length > 4096) req.destroy() })
    req.on('end', async () => {
      const supplied = Buffer.from((req.headers.authorization || '').replace(/^Bearer /, ''))
      const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)) }
      if (!SECRET.length || supplied.length !== SECRET.length || !timingSafeEqual(supplied, SECRET)) return send(401, { error: 'Unauthorized' })
      let p; try { p = JSON.parse(body) } catch { return send(400, { error: 'Invalid request' }) }
      if (typeof p?.userId !== 'string' || p.userId.length > 128 || !Number.isSafeInteger(p.version) || p.version < 0) return send(400, { error: 'Invalid request' })
      const user = await prisma.user.findUnique({ where: { id: p.userId }, select: { moderationStatus: true, moderationVersion: true } })
      send(200, { active: user?.moderationStatus === 'ACTIVE' && user.moderationVersion === p.version })
    })
    return
  }
  const up = http.request({ ...UPSTREAM, method: req.method, path: req.url, headers: req.headers }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
  up.on('error', () => { res.writeHead(502); res.end() })
  req.pipe(up)
}).listen(3102, '127.0.0.1', () => console.log('[gateway] listening on 3102'))
