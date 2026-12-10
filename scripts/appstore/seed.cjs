'use strict'
// App Store screenshot seed. Runs ONLY against the disposable Postgres on a CI
// runner. Creates fictional demo members and walks two of them through the real
// consent → Vibe Room → mutual Vibe → Connection flow over the real APIs, so
// every screen in the screenshots shows genuine app state.
const { randomUUID } = require('node:crypto')
const bcrypt = require('bcryptjs')
const { PrismaClient } = require('@prisma/client')
const { io } = require('socket.io-client')

const dbUrl = process.env.DATABASE_URL || ''
if (process.env.MEETOPIA_DISPOSABLE_DB !== 'yes' || !/@(?:localhost|127\.0\.0\.1):5432\/meetopia(?:\?|$)/.test(dbUrl)) {
  throw new Error('Screenshot seed refuses non-disposable databases.')
}
const API = process.env.SEED_API || 'http://127.0.0.1:3100'
const SIGNAL = process.env.SEED_SIGNAL || 'http://127.0.0.1:3103'
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || ''
if (DEMO_PASSWORD.length < 16) throw new Error('DEMO_PASSWORD missing')
const prisma = new PrismaClient()
const wait = ms => new Promise(r => setTimeout(r, ms))

function nextEvent(socket, name, predicate = () => true, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const handler = p => { if (predicate(p)) { clearTimeout(t); socket.off(name, handler); resolve(p) } }
    const t = setTimeout(() => { socket.off(name, handler); reject(new Error('Timed out: ' + name)) }, timeout)
    socket.on(name, handler)
  })
}
async function api(path, cookie, method = 'GET', body) {
  const r = await fetch(API + path, { method, headers: { Cookie: 'meetopia_session=' + cookie, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(data)}`)
  return data
}
async function member(username, displayName, interests, passwordHash) {
  const user = await prisma.user.create({ data: {
    email: `${username}@example.invalid`, username, displayName, password: passwordHash,
    adultConfirmedAt: new Date(), chemistryIntent: 'relationship', chemistryStyle: 'balanced', chemistryInterests: interests,
  } })
  const cookie = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '')
  await prisma.session.create({ data: { id: cookie, userId: user.id, token: randomUUID(), expiresAt: new Date(Date.now() + 6 * 3600000) } })
  return { id: user.id, cookie, displayName }
}
async function connect(user) {
  const { token } = await api('/api/auth/socket-token', user.cookie)
  const s = io(SIGNAL, { autoConnect: false, transports: ['websocket'], auth: { token, meetopiaProtocol: 3 }, reconnection: false })
  const ok = nextEvent(s, 'connect'); s.connect(); await ok
  await s.timeout(5000).emitWithAck('vibe-room-hello', { version: 3, token })
  return s
}

// Full real flow between two members; returns the saved Connection id.
async function becomeConnections(a, b, { curveball, bridge }) {
  const sa = await connect(a); const sb = await connect(b)
  const offA = nextEvent(sa, 'introduction-offered'); const offB = nextEvent(sb, 'introduction-offered')
  sa.emit('find-user', { themeId: 'music-memories' }); sb.emit('find-user', { themeId: 'music-memories' })
  const [ia, ib] = await Promise.all([offA, offB])
  const firstA = nextEvent(sa, 'vibe-room-state', x => x.index === 0); const firstB = nextEvent(sb, 'vibe-room-state', x => x.index === 0)
  sa.emit('introduction-response', { invitationId: ia.invitationId, accept: true })
  await wait(100)
  sb.emit('introduction-response', { invitationId: ib.invitationId, accept: true })
  const [first] = await Promise.all([firstA, firstB])
  const room = first.sessionId
  const go = async i => { const pa = nextEvent(sa, 'vibe-room-state', x => x.index === i); const pb = nextEvent(sb, 'vibe-room-state', x => x.index === i); sa.emit('vibe-room-next', { sessionId: room }); sb.emit('vibe-room-next', { sessionId: room }); return Promise.all([pa, pb]) }
  await go(1)
  const rev = nextEvent(sa, 'vibe-room-state', x => x.revealed === true)
  sa.emit('vibe-room-answer', { sessionId: room, choice: curveball[0] }); await wait(150)
  sb.emit('vibe-room-answer', { sessionId: room, choice: curveball[1] }); await rev
  await go(2)
  const [atBridge] = await go(3)
  const aActivity = atBridge.bridge.role === 'activity'
  const prop = nextEvent(sa, 'vibe-room-state', x => x.bridge?.proposal)
  sa.emit('vibe-room-contribute', { sessionId: room, choice: aActivity ? bridge.activity : bridge.setting }); await wait(150)
  sb.emit('vibe-room-contribute', { sessionId: room, choice: aActivity ? bridge.setting : bridge.activity })
  const proposed = await prop
  const done = nextEvent(sa, 'vibe-room-state', x => x.completed === true)
  sa.emit('vibe-room-approve', { sessionId: room, revision: proposed.bridge.revision, share: true }); await wait(150)
  sb.emit('vibe-room-approve', { sessionId: room, revision: proposed.bridge.revision, share: true }); await done
  const ma = nextEvent(sa, 'mutual-vibe')
  sa.emit('vibe-tap', { to: sb.id }); sb.emit('vibe-tap', { to: sa.id })
  const { connectionProof } = await ma
  const saved = await api('/api/connections', a.cookie, 'POST', { connectionProof })
  sa.disconnect(); sb.disconnect(); await wait(400)
  return saved.connection.id
}

async function run() {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10)
  const unusable = await bcrypt.hash(randomUUID(), 4)
  const sets = (process.env.DEVICE_SETS || 'iphone69,iphone63,ipad').split(',')
  const sam = await member('sam', 'Sam', ['music', 'books', 'food'], unusable)
  const riley = await member('riley', 'Riley', ['travel', 'outdoors', 'music'], unusable)
  for (const set of sets) {
    // One fictional pair per simulator so the "recent peers" rule never blocks an introduction.
    const maya = await member('maya-' + set, 'Maya', ['music', 'travel', 'food'], hash)
    await member('jordan-' + set, 'Jordan', ['music', 'travel', 'movies'], hash)
    const c1 = await becomeConnections(maya, sam, { curveball: ['explore', 'cozy'], bridge: { activity: 'live-music', setting: 'cafe' } })
    await api(`/api/connections/${c1}/messages`, maya.cookie, 'POST', { content: 'That Curveball answer made me laugh 😄' })
    await wait(1100)
    await api(`/api/connections/${c1}/messages`, sam.cookie, 'POST', { content: 'Ha! Live music at a café still sounds perfect to me.' })
    await wait(1100)
    await api(`/api/connections/${c1}/messages`, maya.cookie, 'POST', { content: 'Same. Want to pick a song for it?' })
    const c2 = await becomeConnections(maya, riley, { curveball: ['cozy', 'cozy'], bridge: { activity: 'music-walk', setting: 'park' } })
    await api(`/api/connections/${c2}/messages`, riley.cookie, 'POST', { content: 'Thanks for the Vibe! Good talking with you.' })
    await prisma.session.deleteMany({ where: { userId: maya.id } })
    console.log('Seeded set', set)
  }
  await prisma.session.deleteMany({ where: { userId: { in: [sam.id, riley.id] } } })
}
run().catch(e => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
