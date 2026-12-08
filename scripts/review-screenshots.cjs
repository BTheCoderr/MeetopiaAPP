'use strict'

// Captures iPhone-sized screenshots of the REAL web app running in CI (disposable
// PostgreSQL, real Next.js, real Socket.IO), including two synthetic adults
// walking through the consent-first flow with Chromium's fake camera.
// Output is review evidence for the WEB experience only; App Store screenshots
// must still come from the iOS binary. Never run against a non-disposable DB.
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { chromium } = require('playwright')

const dbUrl = process.env.DATABASE_URL || ''
if (process.env.MEETOPIA_DISPOSABLE_DB !== 'yes' ||
    !/^postgresql:\/\/postgres:postgres@(?:localhost|127\.0\.0\.1):5432\/meetopia(?:\?|$)/.test(dbUrl)) {
  throw new Error('Screenshot capture refuses non-disposable databases.')
}
const BASE = 'http://127.0.0.1:3100'
const OUT = path.resolve(process.env.SCREENSHOT_DIR || 'review-screenshots')
const THEME = 'music-memories'
fs.mkdirSync(OUT, { recursive: true })
const prisma = new PrismaClient()
const created = []
const log = []
let shot = 0

const device = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }

async function capture(page, name) {
  const file = `${String(++shot).padStart(2, '0')}-${name}.png`
  try {
    await page.screenshot({ path: path.join(OUT, file), fullPage: false })
    log.push(`${file}  ${page.url().replace(BASE, '')}`)
  } catch (error) { log.push(`${file}  FAILED ${error.message}`) }
}

async function makeUser(label, displayName) {
  const username = `ci-review-${label}-${randomUUID().slice(0, 6)}`
  const user = await prisma.user.create({ data: {
    email: `${username}@example.invalid`, username, displayName,
    password: 'ci-only-unusable-password', adultConfirmedAt: new Date(),
    chemistryIntent: 'relationship', chemistryStyle: 'balanced', chemistryInterests: ['music', 'travel', 'food'],
  } })
  created.push(user.id)
  const cookie = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '')
  await prisma.session.create({ data: { id: cookie, userId: user.id, token: randomUUID(), expiresAt: new Date(Date.now() + 3600000) } })
  return cookie
}

async function context(browser, cookie, tag = 'guest') {
  const ctx = await browser.newContext({ ...device, permissions: ['camera', 'microphone'] })
  ctx.on('page', page => {
    page.on('console', msg => { if (/error|warn|match|introduction|vibe|socket/i.test(msg.text())) log.push(`[${tag} console.${msg.type()}] ${msg.text().slice(0, 240)}`) })
    page.on('pageerror', error => log.push(`[${tag} pageerror] ${error.message.slice(0, 240)}`))
  })
  await ctx.addInitScript(() => { try { localStorage.setItem('meetopia_tutorial_v2_completed', 'true') } catch {} })
  if (cookie) await ctx.addCookies([{ name: 'meetopia_session', value: cookie, domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' }])
  return ctx
}

async function visit(page, route, name) {
  try {
    await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 60000 })
    await page.waitForTimeout(800)
  } catch (error) { log.push(`visit ${route} warning: ${error.message}`) }
  await capture(page, name)
}

// Clicks the next sensible control on a Vibe Room page; returns a label or null.
async function advance(page) {
  const enabled = async (re) => {
    const button = page.getByRole('button', { name: re }).first()
    return (await button.count()) && (await button.isVisible()) && (await button.isEnabled()) ? button : null
  }
  const agree = page.getByRole('checkbox', { name: /agree to follow these guidelines/i })
  if ((await agree.count()) && (await agree.isVisible()) && !(await agree.isChecked())) {
    await agree.check(); await page.getByRole('button', { name: /^I agree/ }).click(); return 'accept safety guidelines'
  }
  for (const re of [/^Meet in the Vibe Room$/, /^Find an introduction$/]) {
    const b = await enabled(re); if (b) { await b.click(); return re.source }
  }
  const chosen = await page.locator('button[aria-pressed="true"]').count()
  if (!chosen) {
    const options = page.locator('button[aria-pressed="false"]:not([disabled])')
    if (await options.count()) { await options.first().click(); return 'choose option' }
  }
  for (const re of [/^Approve (?:&|and) share if we both Vibe$/, /^Create something together$/, /^Ready for next round$/, /^Send a Vibe$/]) {
    const b = await enabled(re); if (b) { await b.click(); return re.source }
  }
  return null
}

async function main() {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
  try {
    const guest = await (await context(browser, null)).newPage()
    for (const [route, name] of [['/', 'home'], ['/auth/signup', 'signup'], ['/auth/signin', 'signin'],
      ['/auth/forgot-password', 'forgot-password'], ['/support', 'support'], ['/privacy', 'privacy'], ['/safety', 'safety']]) {
      await visit(guest, route, `guest-${name}`)
    }

    const a = await (await context(browser, await makeUser('a', 'Avery (CI test)'), 'A')).newPage()
    const b = await (await context(browser, await makeUser('b', 'Jordan (CI test)'), 'B')).newPage()
    // WebRTC evidence: did each independent browser reach a connected peer
    // connection and receive decoded remote video (Chromium fake camera)?
    const media = { A: { connected: false, states: [], remoteVideo: 0 }, B: { connected: false, states: [], remoteVideo: 0 } }
    for (const [page, tag] of [[a, 'A'], [b, 'B']]) {
      page.on('console', msg => {
        const m = /connectionState\S*\s+(?:\(signaling hook\)\s+)?(\w+)/.exec(msg.text())
        if (!m) return
        media[tag].states.push(m[1])
        if (m[1] === 'connected') media[tag].connected = true
      })
    }
    const sampleVideo = async (page, tag) => {
      const best = await page.evaluate(() => Math.max(0, ...Array.from(document.querySelectorAll('video'))
        .filter(v => !v.muted) // local self-view is muted; the remote video is not
        .map(v => v.readyState >= 2 ? v.videoWidth : 0))).catch(() => 0)
      media[tag].remoteVideo = Math.max(media[tag].remoteVideo, best)
    }
    const describe = async (page, tag) => {
      const buttons = await page.locator('button:visible').evaluateAll(els => els.map(e => `${e.innerText.trim() || e.getAttribute('aria-label')}${e.disabled ? '(disabled)' : ''}`).filter(Boolean).slice(0, 25)).catch(() => [])
      const text = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400)
      log.push(`[${tag} state] url=${page.url().replace(BASE, '')} buttons=${JSON.stringify(buttons)} text=${text}`)
    }
    for (const [route, name] of [['/start', 'start'], ['/chemistry/passport', 'passport'], ['/sessions', 'sessions'], ['/profile', 'account']]) {
      await visit(a, route, `member-${name}`)
    }

    await visit(a, `/chat/video?themeId=${THEME}`, 'a-searching')
    await visit(b, `/chat/video?themeId=${THEME}`, 'b-joined')
    let idle = 0
    for (let step = 0; step < 40 && idle < 8; step++) {
      const doneA = await advance(a).catch(e => (log.push(`A step ${step}: ${e.message}`), null))
      await a.waitForTimeout(700)
      const doneB = await advance(b).catch(e => (log.push(`B step ${step}: ${e.message}`), null))
      await b.waitForTimeout(1200)
      await sampleVideo(a, 'A'); await sampleVideo(b, 'B')
      if (doneA || doneB) {
        idle = 0
        log.push(`step ${step}: A=${doneA || '-'} B=${doneB || '-'}`)
        await capture(a, `flow-a-${step}`)
        await capture(b, `flow-b-${step}`)
      } else { idle++; if (idle === 1 || idle === 8) { await describe(a, 'A'); await describe(b, 'B') } }
    }
    for (const tag of ['A', 'B']) {
      const m = media[tag]
      log.push(`MEDIA ${tag}: peerConnected=${m.connected} maxDecodedVideoWidth=${m.remoteVideo} states=${[...new Set(m.states)].join('>') || 'none'}`)
    }
    log.push(`MEDIA RESULT: ${media.A.connected && media.B.connected ? 'PASS both browsers reached a connected WebRTC peer connection' : 'NOT CONFIRMED'}`)
    for (const line of log.filter(l => l.startsWith('MEDIA'))) console.log(line)
    await capture(a, 'flow-a-final')
    await capture(b, 'flow-b-final')
    await visit(a, '/connections', 'after-connections')
    const link = a.locator('a[href^="/connections/"]').first()
    if (await link.count()) { await link.click().catch(() => {}); await a.waitForTimeout(1500); await capture(a, 'after-connection-detail') }
  } finally {
    await browser.close()
    fs.writeFileSync(path.join(OUT, 'INDEX.txt'),
      'Synthetic CI users on a disposable database. Web build only - not the iOS binary.\n\n' + log.join('\n') + '\n')
    if (created.length) {
      const ids = { in: created }
      await prisma.$transaction([
        prisma.message.deleteMany({ where: { OR: [{ senderId: ids }, { receiverId: ids }] } }),
        prisma.report.deleteMany({ where: { OR: [{ reporterId: ids }, { reportedUserId: ids }] } }),
        prisma.feedback.deleteMany({ where: { userId: ids } }),
        prisma.session.deleteMany({ where: { userId: ids } }),
        prisma.user.deleteMany({ where: { id: ids } }),
      ]).catch(error => console.error('cleanup failed', error.message))
    }
    await prisma.$disconnect()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
