'use strict'
// Screenshot helper: the fictional demo member "Jordan" plays the other side of
// a real introduction and Vibe Room so the simulator shows genuine app states.
// CI-only, local servers only. Uses the same socket protocol as the apps.
const { io } = require('socket.io-client')
const API = 'http://127.0.0.1:3100'
const SIGNAL = 'http://127.0.0.1:3103'
if (process.env.MEETOPIA_DISPOSABLE_DB !== 'yes') throw new Error('CI only')
const USER = process.env.BOT_USER || 'jordan'
const log = (...a) => console.log('[bot]', ...a)
const later = (ms, fn) => setTimeout(fn, ms)

async function main() {
  const r = await fetch(API + '/api/auth/signin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: USER, password: process.env.DEMO_PASSWORD }) })
  const cookie = (r.headers.get('set-cookie') || '').match(/meetopia_session=([^;]+)/)?.[1]
  if (!r.ok || !cookie) throw new Error('bot sign-in failed ' + r.status)
  const { token } = await (await fetch(API + '/api/auth/socket-token', { headers: { Cookie: 'meetopia_session=' + cookie } })).json()
  const s = io(SIGNAL, { transports: ['websocket'], auth: { token, meetopiaProtocol: 3 }, reconnection: true })
  let partnerId = null, inRoom = false
  const done = new Set()
  const once = (key, ms, fn) => { if (done.has(key)) return; done.add(key); later(ms, fn) }
  s.on('disconnect', reason => { log('disconnected', reason); if (reason === 'io server disconnect') setTimeout(async () => { try { const t = await (await fetch(API + '/api/auth/socket-token', { headers: { Cookie: 'meetopia_session=' + cookie } })).json(); s.auth.token = t.token; s.connect() } catch (e) { log('reconnect failed', e.message) } }, 2000) })
  s.on('account-restricted', m => log('account-restricted', JSON.stringify(m)))
  s.on('connect', async () => {
    inRoom = false; partnerId = null; done.clear()
    await s.timeout(5000).emitWithAck('vibe-room-hello', { version: 3, token: s.auth.token }).catch(() => {}); log('connected as', USER) })
  s.on('introduction-offered', invite => { log('introduction offered'); later(1500, () => s.emit('introduction-response', { invitationId: invite.invitationId, accept: true })) })
  s.on('user-found', p => { partnerId = p.partnerId; inRoom = true; log('paired') })
  s.on('vibe-room-state', st => {
    inRoom = true
    const room = st.sessionId, i = st.index
    log('state', i, st.round?.title, JSON.stringify({ myChoice: st.myChoice, revealed: st.revealed, bridge: st.bridge && { role: st.bridge.role, mine: st.bridge.myChoice, proposal: st.bridge.proposal, approved: st.bridge.approved, rev: st.bridge.revision }, completed: st.completed }))
    if (st.completed) { once('vibe', 4000, () => partnerId && s.emit('vibe-tap', { to: partnerId })); return }
    if (st.bridge) {
      if (!st.bridge.myChoice) once('contribute', 2500, () => s.emit('vibe-room-contribute', { sessionId: room, choice: st.bridge.role === 'activity' ? 'live-music' : 'cafe' }))
      if (st.bridge.proposal && !st.bridge.approved) once('approve-' + st.bridge.revision, 3000, () => s.emit('vibe-room-approve', { sessionId: room, revision: st.bridge.revision, share: true }))
      return
    }
    const options = st.round?.options || []
    if (options.length && !st.myChoice && !st.revealed) once('answer-' + i, 2500, () => s.emit('vibe-room-answer', { sessionId: room, choice: options[0].id }))
    if (!options.length || st.revealed) once('next-' + i, 6000, () => s.emit('vibe-room-next', { sessionId: room }))
  })
  for (const ev of ['partner-left', 'peer-disconnected', 'introduction-ended', 'introduction-declined']) s.on(ev, () => { inRoom = false; partnerId = null; done.clear() })
  setInterval(() => { if (s.connected && !inRoom) s.emit('find-user', { themeId: 'music-memories' }) }, 15000)
}
main().catch(e => { console.error(e); process.exit(1) })
