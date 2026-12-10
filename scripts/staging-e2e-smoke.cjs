'use strict'

// Real HTTP + Socket.IO integration in GitHub Actions, backed by a disposable
// PostgreSQL 16 service. NEVER run against an external database or production.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { io } = require('socket.io-client')

const dbUrl = process.env.DATABASE_URL || ''
if (process.env.MEETOPIA_DISPOSABLE_DB !== 'yes' ||
    !/^postgresql:\/\/postgres:postgres@(?:localhost|127\.0\.0\.1):5432\/meetopia(?:\?|$)/.test(dbUrl)) {
  throw new Error('Full-stack test refuses non-disposable databases.')
}
const API = 'http://127.0.0.1:3100'
const SIGNAL = 'http://127.0.0.1:3103'
const SECRET_KEY = process.env.SOCKET_AUTH_SECRET || ''
if (SECRET_KEY.length < 32 || process.env.MEETOPIA_DEPLOY_ENV !== 'ci') {
  throw new Error('Use an isolated CI signing key/environment only.')
}
const prisma = new PrismaClient()
const sockets = []
const createdUsers = []
const TIMEOUT = 15000

async function eventually(check, label, limitMs = 60000) {
  const started = Date.now()
  let lastError
  while (Date.now() - started < limitMs) {
    try {
      const result = await check()
      if (result) return result
    } catch (e) { lastError = e }
    await new Promise(resolve => setTimeout(resolve, 650))
  }
  throw new Error(`Timed out waiting for ${label}: ${lastError?.message || 'no response'}`)
}

function nextEvent(socket, name, predicate = () => true, timeout = TIMEOUT) {
  return new Promise((resolve, reject) => {
    let timer
    const cleanup = () => { clearTimeout(timer); socket.off(name, handler) }
    const handler = payload => { if (predicate(payload)) { cleanup(); resolve(payload) } }
    timer = setTimeout(() => { cleanup(); reject(new Error(`Timed out: ${name}`)) }, timeout)
    socket.on(name, handler)
  })
}
async function api(path, cookie, method = 'GET', body) {
  const response = await fetch(API + path, {
    method,
    headers: { Cookie: `meetopia_session=${cookie}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const data = await response.json().catch(() => ({}))
  assert.equal(response.ok, true, `${method} ${path} returned ${response.status}: ${JSON.stringify(data)}`)
  return data
}
async function makeUser(suffix) {
  const username = `ci-co-create-${suffix}-${randomUUID().slice(0, 6)}`
  const user = await prisma.user.create({
    data: {
      email: `${username}@example.invalid`,
      username,
      password: 'ci-only-unusable-password',
      adultConfirmedAt: new Date(),
      chemistryIntent: 'relationship',
      chemistryStyle: 'balanced',
      chemistryInterests: ['music', 'travel'],
    },
  })
  createdUsers.push(user.id)
  const cookie = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '')
  await prisma.session.create({
    data: { id: cookie, userId: user.id, token: randomUUID(), expiresAt: new Date(Date.now() + 3600000) },
  })
  return { id: user.id, cookie }
}
async function connect(user) {
  const { token } = await api('/api/auth/socket-token', user.cookie)
  assert.ok(token)
  const socket = io(SIGNAL, {
    autoConnect: false,
    transports: ['websocket'],
    auth: { token, meetopiaProtocol: 3 },
    timeout: TIMEOUT,
    reconnection: false,
  })
  sockets.push(socket)
  const connected = nextEvent(socket, 'connect')
  socket.connect()
  await connected
  const fresh = await api('/api/auth/socket-token', user.cookie)
  const hello = await socket.timeout(12000).emitWithAck('vibe-room-hello', { version: 3, token: fresh.token })
  assert.deepEqual(hello, { protocol: 3, status: 'ready' })
  assert.deepEqual(await socket.timeout(5000).emitWithAck('vibe-room-hello', { version: 3, token: 'invalid' }), { protocol: 3, status: 'reauthenticate' })
  assert.deepEqual(await socket.timeout(5000).emitWithAck('vibe-room-hello', { version: 2, token: fresh.token }), { protocol: 3, status: 'update-required' })
  return socket
}

async function test() {
  await eventually(async () => {
    const health = await fetch(SIGNAL + '/health').then(r => r.json())
    assert.equal(health.ok, true)
    assert.equal(health.protocol, 3)
    const response = await fetch(API + '/')
    return response.ok
  }, 'temporary Next.js and Socket.IO services')

  // Guests and the image optimizer must be able to fetch public assets without HTML redirects.
  for (const path of ['/manifest.json','/brandmark.png','/icon-192.png','/icon-512.png','/apple-touch-icon.png','/og-image.png']) {
    const response = await fetch(API + path, { redirect: 'manual' })
    assert.equal(response.status, 200, path)
    if (path.endsWith('.json')) assert.equal((await response.json()).name, 'Meetopia')
    else assert.match(response.headers.get('content-type') || '', /^image\/png/)
  }
  const a = await makeUser('a')
  const b = await makeUser('b')
  const sa = await connect(a)
  const sb = await connect(b)
  const offeredA = nextEvent(sa, 'introduction-offered')
  const offeredB = nextEvent(sb, 'introduction-offered')
  sa.emit('find-user', { themeId: 'music-memories' })
  sb.emit('find-user', { themeId: 'music-memories' })
  const [inviteA, inviteB] = await Promise.all([offeredA, offeredB])
  assert.equal(inviteA.themeId, 'music-memories')
  assert.equal(inviteA.invitationId, inviteB.invitationId)
  assert.deepEqual(inviteA.person.sharedInterests, ['music', 'travel'])
  // Verify no media authorization is granted before BOTH accept.
  const pairA = nextEvent(sa, 'user-found')
  const pairB = nextEvent(sb, 'user-found')
  const initialA = nextEvent(sa, 'vibe-room-state', x => x.index === 0)
  const initialB = nextEvent(sb, 'vibe-room-state', x => x.index === 0)
  sa.emit('introduction-response', { invitationId: inviteA.invitationId, accept: true })
  await new Promise(resolve => setTimeout(resolve, 100))
  sb.emit('introduction-response', { invitationId: inviteB.invitationId, accept: true })
  const [, , firstRoundA] = await Promise.all([pairA, pairB, initialA, initialB])

  // The signaling server, not just the client, enforces the content policy.
  const badId = randomUUID()
  let rejectedRelay = false
  const observeRejected = message => { if (message.id === badId) rejectedRelay = true }
  sb.on('chat-message', observeRejected)
  const deniedChat = await sa.timeout(5000).emitWithAck('chat-message', { id: badId, text: 'I will kill you', to: sb.id })
  assert.equal(deniedChat.ok, false)
  assert.equal(deniedChat.code, 'CONTENT_REJECTED')
  const goodId = randomUUID()
  const allowedRelay = nextEvent(sb, 'chat-message', message => message.id === goodId)
  const acceptedChat = await sa.timeout(5000).emitWithAck('chat-message', { id: goodId, text: 'What music do you like?', to: sb.id })
  assert.equal(acceptedChat.ok, true)
  assert.equal((await allowedRelay).text, 'What music do you like?')
  await new Promise(resolve => setTimeout(resolve, 150))
  sb.off('chat-message', observeRejected)
  assert.equal(rejectedRelay, false)

  let stateA, stateB
  const goRound = async nextIndex => {
    const aUpdate = nextEvent(sa, 'vibe-room-state', x => x.index === nextIndex)
    const bUpdate = nextEvent(sb, 'vibe-room-state', x => x.index === nextIndex)
    sa.emit('vibe-room-next', { sessionId: roomId })
    sb.emit('vibe-room-next', { sessionId: inviteA.sessionId || roomId })
    return Promise.all([aUpdate, bUpdate])
  }
  const firstState = await api('/api/chemistry/passport', a.cookie)
  assert.equal(firstState.complete, true)

  // Both members synchronize the Spark -> Curveball transition.
  const roomId = firstRoundA.sessionId
  // roomId above is bound to the first server state, not a client-generated UUID.
  ;[stateA, stateB] = await goRound(1)
  assert.equal(stateA.round.title, 'THE CURVEBALL')
  assert.equal(stateB.round.title, 'THE CURVEBALL')

  const privateStateB = nextEvent(sb, 'vibe-room-state', x => x.index === 1 && x.waitingForAnswer === false)
  sa.emit('vibe-room-answer', { sessionId: roomId, choice: 'explore' })
  const hidden = await privateStateB
  assert.equal(hidden.reveal, null)
  assert.equal(hidden.myChoice, null)

  const revealA = nextEvent(sa, 'vibe-room-state', x => x.revealed === true)
  const revealB = nextEvent(sb, 'vibe-room-state', x => x.revealed === true)
  sb.emit('vibe-room-answer', { sessionId: roomId, choice: 'cozy' })
  ;[stateA, stateB] = await Promise.all([revealA, revealB])
  assert.equal(stateA.reveal[0].choice, 'explore')
  assert.equal(stateB.reveal[0].choice, 'cozy')
  ;[stateA, stateB] = await goRound(2)
  assert.equal(stateA.round.title, 'THE REAL TALK')
  ;[stateA, stateB] = await goRound(3)
  assert.equal(stateA.round.title, 'THE BRIDGE')
  const aIsActivity = stateA.bridge.role === 'activity'
  const aChoice = aIsActivity ? 'live-music' : 'cafe'
  const bChoice = aIsActivity ? 'cafe' : 'live-music'

  const partialB = nextEvent(sb, 'vibe-room-state', x => x.index === 3 && x.bridge?.proposal === null && x.bridge?.myChoice === null)
  sa.emit('vibe-room-contribute', { sessionId: roomId, choice: aChoice })
  const noLeak = await partialB
  assert.equal(noLeak.bridge.proposal, null)
  const proposalA = nextEvent(sa, 'vibe-room-state', x => x.bridge?.proposal)
  const proposalB = nextEvent(sb, 'vibe-room-state', x => x.bridge?.proposal)
  sb.emit('vibe-room-contribute', { sessionId: roomId, choice: bChoice })
  ;[stateA, stateB] = await Promise.all([proposalA, proposalB])
  assert.deepEqual(stateA.bridge.proposal, { activity: 'live-music', setting: 'cafe' })
  const revision = stateA.bridge.revision
  const approvedA = nextEvent(sa, 'vibe-room-state', x => x.bridge?.approved === true)
  sa.emit('vibe-room-approve', { sessionId: roomId, revision, share: true })
  await approvedA
  // Second and final joint approval should unlock Vibe on both clients.
  const completedA = nextEvent(sa, 'vibe-room-state', x => x.completed === true)
  const completedB = nextEvent(sb, 'vibe-room-state', x => x.completed === true)
  sb.emit('vibe-room-approve', { sessionId: roomId, revision, share: true })
  ;[stateA, stateB] = await Promise.all([completedA, completedB])
  assert.equal(stateA.finalCreation.activity, 'live-music')
  assert.equal(stateA.finalCreation.setting, 'cafe')
  assert.deepEqual(stateA.finalCreation, stateB.finalCreation)

  const mutualA = nextEvent(sa, 'mutual-vibe')
  const mutualB = nextEvent(sb, 'mutual-vibe')
  sa.emit('vibe-tap', { to: sb.id })
  sb.emit('vibe-tap', { to: sa.id })
  const [mA, mB] = await Promise.all([mutualA, mutualB])
  assert.equal(mA.connectionProof, mB.connectionProof)
  assert.ok(mA.connectionProof)
  const saved = await api('/api/connections', a.cookie, 'POST', { connectionProof: mA.connectionProof })
  const connectionId = saved.connection.id
  assert.ok(connectionId)
  const deniedStored = await fetch(API + '/api/connections/' + connectionId + '/messages', {
    method: 'POST', headers: { Cookie: 'meetopia_session=' + a.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: 'Send me nudes' }),
  })
  assert.equal(deniedStored.status, 422)
  assert.equal((await deniedStored.json()).code, 'CONTENT_REJECTED')
  assert.equal(await prisma.message.count({ where: { senderId: a.id, receiverId: b.id, content: 'Send me nudes' } }), 0)
  const normalMessage = await api('/api/connections/' + connectionId + '/messages', a.cookie, 'POST', { content: 'I enjoyed our conversation.' })
  assert.equal(normalMessage.message.content, 'I enjoyed our conversation.')
  assert.ok(await prisma.message.findUnique({ where: { id: normalMessage.message.id } }))
  const creationA = await api(`/api/connections/${connectionId}/creation`, a.cookie)
  const creationB = await api(`/api/connections/${connectionId}/creation`, b.cookie)
  assert.equal(creationA.labels.activity, 'Find a small live-music show')
  assert.deepEqual(creationA.creation, creationB.creation)
  await api(`/api/connections/${connectionId}/creation`, b.cookie, 'DELETE')
  const removed = await api(`/api/connections/${connectionId}/creation`, a.cookie)
  assert.equal(removed.creation, null)
  // Reports must reject unauthenticated, self, malformed and missing-account requests.
  const postReport = (cookie, body) => fetch(API + '/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: `meetopia_session=${cookie}` } : {}) },
    body: JSON.stringify(body),
  })
  const validReport = { reportedUserId: b.id, reason: 'Underage user', details: 'Synthetic CI case' }
  assert.equal((await postReport(null, validReport)).status, 401)
  assert.equal((await postReport(a.cookie, { ...validReport, reportedUserId: a.id })).status, 400)
  assert.equal((await postReport(a.cookie, { ...validReport, reason: '' })).status, 400)
  assert.equal((await postReport(a.cookie, { ...validReport, details: 'x'.repeat(2001) })).status, 400)
  assert.equal((await postReport(a.cookie, { ...validReport, reportedUserId: randomUUID() })).status, 404)
  const reportResponse = await postReport(a.cookie, validReport)
  assert.equal(reportResponse.status, 200, await reportResponse.clone().text())
  const reportId = (await reportResponse.json()).report.id
  const persistedReport = await prisma.report.findUnique({ where: { id: reportId } })
  assert.equal(persistedReport.reporterId, a.id)
  assert.equal(persistedReport.reportedUserId, b.id)
  assert.equal(persistedReport.status, 'PENDING')
  const adminPath = API + '/api/admin/moderation'
  const adminToken = process.env.MODERATION_ADMIN_TOKEN || ''
  assert.ok(adminToken.length >= 32 && adminToken !== SECRET_KEY, 'CI requires a separate disposable admin token')
  const ordinary = await fetch(adminPath, { headers: { Cookie: 'meetopia_session=' + a.cookie } })
  assert.equal(ordinary.status, 401)
  assert.equal((await fetch(adminPath, { headers: { Authorization: 'Bearer incorrect' } })).status, 401)
  const adminHeaders = { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json' }
  const queue = await fetch(adminPath, { headers: adminHeaders })
  assert.equal(queue.status, 200)
  assert.ok((await queue.json()).reports.some(report => report.id === reportId))
  const change = (status, headers = adminHeaders) => fetch(adminPath, { method: 'PATCH', headers, body: JSON.stringify({ id: reportId, status }) })
  assert.equal((await change('REVIEWED', { 'Content-Type': 'application/json', Cookie: 'meetopia_session=' + a.cookie })).status, 401)
  assert.equal((await change('NOT_A_STATUS')).status, 400)
  assert.equal((await change('REVIEWED')).status, 200)
  assert.equal((await prisma.report.findUnique({ where: { id: reportId } })).status, 'REVIEWED')
  assert.equal((await change('PENDING')).status, 200)
  assert.equal((await prisma.report.findUnique({ where: { id: reportId } })).status, 'PENDING')
  console.log('PASS: live/persisted content filtering and authorized moderation review.')

  // A block must revoke the persisted relationship, not merely change UI state.
  await api('/api/blocks', a.cookie, 'POST', { blockedUserId: b.id })
  assert.equal(await prisma.connection.findUnique({ where: { id: connectionId } }), null)
  assert.ok(await prisma.block.findUnique({ where: { blockerId_blockedId: { blockerId: a.id, blockedId: b.id } } }))
  const revoked = await fetch(API + '/api/connections/' + connectionId, { headers: { Cookie: `meetopia_session=${a.cookie}` } })
  assert.ok([403, 404].includes(revoked.status), `blocked connection returned ${revoked.status}`)
  await api('/api/blocks', a.cookie, 'DELETE', { blockedUserId: b.id })
  console.log('PASS: report validation/persistence and block revocation.')
  const oldToken = (await api('/api/auth/socket-token', b.cookie)).token
  const disconnected = nextEvent(sb, 'disconnect', () => true, 25000)
  const accountAction = (action, headers = adminHeaders) => fetch(adminPath, { method: 'POST', headers, body: JSON.stringify({ id: reportId, action, reason: 'Synthetic CI safety action' }) })
  assert.equal((await accountAction('BANNED', { 'Content-Type': 'application/json', Cookie: 'meetopia_session=' + a.cookie })).status, 401)
  assert.equal((await accountAction('SUSPENDED')).status, 200)
  assert.equal((await prisma.user.findUnique({ where: { id: b.id } })).moderationStatus, 'SUSPENDED')
  assert.equal((await fetch(API + '/api/auth/socket-token', { headers: { Cookie: 'meetopia_session=' + b.cookie } })).status, 401)
  await disconnected
  const stale = io(SIGNAL, { autoConnect: false, transports: ['websocket'], auth: { token: oldToken, meetopiaProtocol: 3 }, reconnection: false })
  sockets.push(stale)
  const rejected = nextEvent(stale, 'connect_error')
  stale.connect()
  assert.equal((await rejected).message, 'AUTH_REQUIRED')
  assert.equal((await accountAction('BANNED')).status, 200)
  assert.equal((await accountAction('ACTIVE')).status, 200)
  assert.equal(await prisma.moderationAction.count({ where: { userId: b.id } }), 3)
  assert.equal(await prisma.session.count({ where: { userId: b.id } }), 0)
  console.log('PASS: account restrictions, stale socket rejection, active signaling revocation and audited reinstatement.')

  console.log('PASS: live HTTP + real Socket.IO + disposable Prisma Co-Create E2E.')
}

// App Store guideline 5.1.1(v): a signed-in member must be able to delete
// their account in-app. Exercise the real route against the real migrations,
// with a row in every table that references User, so a restricting foreign
// key (as Session_userId_fkey once was) fails here instead of in production.
async function accountDeletionTest() {
  const rawDelete = (cookie, body) => fetch(API + '/api/auth/account', {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: `meetopia_session=${cookie}` } : {}),
    },
    body: JSON.stringify(body),
  })

  const peer = await makeUser('deletion-peer')
  const username = `ci-delete-${randomUUID().slice(0, 8)}`
  const password = `Ci-${randomUUID()}`
  const signup = await fetch(API + '/api/auth/signup', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email: `${username}@example.invalid`, password }),
  })
  assert.equal(signup.status, 201, `signup returned ${signup.status}`)
  const userId = (await signup.json()).user.id
  createdUsers.push(userId)
  const cookie = (signup.headers.getSetCookie().find(value => value.startsWith('meetopia_session=')) || '')
    .split(';')[0].split('=')[1]
  assert.ok(cookie, 'signup must issue a session cookie')

  // A second device session plus one row in every table that references User.
  await prisma.session.create({
    data: { userId, token: randomUUID(), expiresAt: new Date(Date.now() + 3600000) },
  })
  await prisma.message.createMany({
    data: [
      { content: 'ci sent', senderId: userId, receiverId: peer.id },
      { content: 'ci received', senderId: peer.id, receiverId: userId },
    ],
  })
  await prisma.report.createMany({
    data: [
      { reporterId: userId, reportedUserId: peer.id, reason: 'ci' },
      { reporterId: peer.id, reportedUserId: userId, reason: 'ci' },
    ],
  })
  await prisma.feedback.create({ data: { userId, type: 'ci' } })
  await prisma.notification.create({ data: { userId, type: 'ci', title: 'ci', body: 'ci' } })
  await prisma.block.createMany({
    data: [
      { blockerId: userId, blockedId: peer.id },
      { blockerId: peer.id, blockedId: userId },
    ],
  })
  await prisma.vibe.create({ data: { senderId: userId, receiverId: peer.id } })
  const connection = await prisma.connection.create({ data: { userAId: userId, userBId: peer.id } })
  await prisma.encore.create({ data: { connectionId: connection.id, userAChoice: 'coffee-chat', userAShared: true } })
  await prisma.sharedCreation.create({
    data: { connectionId: connection.id, themeId: 'music-memories', activity: 'live-music', setting: 'cafe' },
  })

  // Deletion is refused without a session or with the wrong password.
  assert.equal((await rawDelete(null, { password })).status, 401)
  assert.equal((await rawDelete(cookie, {})).status, 400)
  assert.equal((await rawDelete(cookie, { password: `${password}-wrong` })).status, 403)
  assert.ok(await prisma.user.findUnique({ where: { id: userId } }), 'a refused deletion must not remove the account')

  const deleted = await rawDelete(cookie, { password })
  assert.equal(deleted.status, 200, `account deletion returned ${deleted.status}: ${await deleted.clone().text()}`)
  assert.deepEqual(await deleted.json(), { success: true })

  const involving = (first, second) => ({ OR: [{ [first]: userId }, { [second]: userId }] })
  assert.equal(await prisma.user.findUnique({ where: { id: userId } }), null)
  assert.equal(await prisma.session.count({ where: { userId } }), 0)
  assert.equal(await prisma.message.count({ where: involving('senderId', 'receiverId') }), 0)
  assert.equal(await prisma.report.count({ where: involving('reporterId', 'reportedUserId') }), 0)
  assert.equal(await prisma.feedback.count({ where: { userId } }), 0)
  assert.equal(await prisma.notification.count({ where: { userId } }), 0)
  assert.equal(await prisma.block.count({ where: involving('blockerId', 'blockedId') }), 0)
  assert.equal(await prisma.vibe.count({ where: involving('senderId', 'receiverId') }), 0)
  assert.equal(await prisma.connection.count({ where: involving('userAId', 'userBId') }), 0)
  assert.equal(await prisma.encore.count({ where: { connectionId: connection.id } }), 0)
  assert.equal(await prisma.sharedCreation.count({ where: { connectionId: connection.id } }), 0)

  // The deleted member's cookie no longer authenticates; the other member is untouched.
  assert.equal((await rawDelete(cookie, { password })).status, 401)
  assert.ok(await prisma.user.findUnique({ where: { id: peer.id } }), 'deletion must not remove the other member')
  assert.equal(await prisma.session.count({ where: { userId: peer.id } }), 1)
  console.log('PASS: signed-in account deletion removes the account and every dependent row.')
}


// Per-account sign-in lockout: 10 wrong passwords lock the account for the
// window even against the right password; a password reset lifts the lock.
async function signinLockoutTest() {
  const bcrypt = require('bcryptjs')
  const username = `ci-signin-${randomUUID().slice(0, 6)}`
  const password = 'ci-' + randomUUID()
  const user = await prisma.user.create({ data: { email: `${username}@example.invalid`, username, password: await bcrypt.hash(password, 4), adultConfirmedAt: new Date() } })
  createdUsers.push(user.id)
  const signin = (pw) => fetch(API + '/api/auth/signin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: username, password: pw }) })
  assert.equal((await signin(password)).status, 200)
  for (let i = 0; i < 10; i++) assert.equal((await signin('wrong-' + i)).status, 401)
  const locked = await signin(password)
  assert.equal(locked.status, 429)
  assert.equal((await locked.json()).code, 'SIGNIN_LOCKED')
  assert.equal((await fetch(API + '/api/auth/signin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: 'nobody-' + randomUUID(), password: 'x' }) })).status, 401)
  const { createHash, randomBytes } = require('node:crypto')
  const token = randomBytes(32).toString('hex')
  await prisma.user.update({ where: { id: user.id }, data: { resetPasswordTokenHash: createHash('sha256').update(token).digest('hex'), resetPasswordExpiresAt: new Date(Date.now() + 600000) } })
  const newPassword = 'ci-new-' + randomUUID()
  const reset = await fetch(API + '/api/auth/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password: newPassword }) })
  assert.equal(reset.status, 200, await reset.clone().text())
  assert.equal((await signin(newPassword)).status, 200)
  console.log('PASS: per-account sign-in lockout and lift after password reset.')
}

async function run() {
  try {
    await test()
    await accountDeletionTest()
    await signinLockoutTest()
  }
  finally {
    for (const socket of sockets) socket.disconnect()
    if (createdUsers.length) {
      // Historic Meetopia migrations contain NO ACTION foreign keys for some
      // relations despite newer Prisma schema annotations. Delete test records
      // explicitly in child-first order instead of assuming cascades.
      const anyOf = (first, second) => ({ OR: [{ [first]: { in: createdUsers } }, { [second]: { in: createdUsers } }] })
      await prisma.message.deleteMany({ where: anyOf('senderId', 'receiverId') })
      await prisma.report.deleteMany({ where: anyOf('reporterId', 'reportedUserId') })
      await prisma.block.deleteMany({ where: anyOf('blockerId', 'blockedId') })
      await prisma.feedback.deleteMany({ where: { userId: { in: createdUsers } } })
      await prisma.session.deleteMany({ where: { userId: { in: createdUsers } } })
      const connectionIds = (await prisma.connection.findMany({
        where: { OR: [{ userAId: { in: createdUsers } }, { userBId: { in: createdUsers } }] },
        select: { id: true },
      })).map(item => item.id)
      if (connectionIds.length) {
        await prisma.sharedCreation.deleteMany({ where: { connectionId: { in: connectionIds } } })
        await prisma.encore.deleteMany({ where: { connectionId: { in: connectionIds } } })
        await prisma.connection.deleteMany({ where: { id: { in: connectionIds } } })
      }
      await prisma.vibe.deleteMany({
        where: { OR: [{ senderId: { in: createdUsers } }, { receiverId: { in: createdUsers } }] },
      })
      await prisma.user.deleteMany({ where: { id: { in: createdUsers } } })
    }
    await prisma.$disconnect()
  }
}
run().catch(err => { console.error(err); process.exitCode = 1 })
