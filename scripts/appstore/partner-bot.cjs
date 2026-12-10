'use strict'
// Screenshot helper: a second demo member ("Jordan") who waits in the
// Music & Memories session and accepts an introduction, so the simulator can
// show the real consent screen and Vibe Room. CI-only, local servers only.
const { io } = require('socket.io-client')
const API = 'http://127.0.0.1:3100'
const SIGNAL = 'http://127.0.0.1:3103'
if (process.env.MEETOPIA_DISPOSABLE_DB !== 'yes') throw new Error('CI only')

async function main() {
  const r = await fetch(API + '/api/auth/signin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: 'jordan', password: process.env.DEMO_PASSWORD }) })
  const cookie = (r.headers.get('set-cookie') || '').match(/meetopia_session=([^;]+)/)?.[1]
  if (!r.ok || !cookie) throw new Error('bot sign-in failed ' + r.status)
  const { token } = await (await fetch(API + '/api/auth/socket-token', { headers: { Cookie: 'meetopia_session=' + cookie } })).json()
  const s = io(SIGNAL, { transports: ['websocket'], auth: { token, meetopiaProtocol: 3 }, reconnection: true })
  let inRoom = false
  s.on('connect', async () => {
    await s.timeout(5000).emitWithAck('vibe-room-hello', { version: 3, token }).catch(() => {})
    console.log('[bot] connected')
  })
  s.on('introduction-offered', invite => {
    console.log('[bot] introduction offered; accepting')
    setTimeout(() => s.emit('introduction-response', { invitationId: invite.invitationId, accept: true }), 1500)
  })
  s.on('vibe-room-state', st => { inRoom = true; console.log('[bot] room state', st.index, st.round?.title) })
  for (const ev of ['partner-left', 'peer-disconnected', 'introduction-ended', 'introduction-declined']) s.on(ev, () => { inRoom = false })
  setInterval(() => { if (s.connected && !inRoom) s.emit('find-user', { themeId: 'music-memories' }) }, 4000)
}
main().catch(e => { console.error(e); process.exit(1) })
