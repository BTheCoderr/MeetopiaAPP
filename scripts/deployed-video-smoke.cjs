'use strict'
// Explicit deployed-preview smoke: two disposable synthetic accounts only.
// No production credentials, no real camera, no third-party consent.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { chromium } = require('playwright')
const origin = 'https://deploy-preview-51--meetopia-live.netlify.app'
const accounts = []
let browser
async function request(context, method, path, data, expected) {
  const response = await context.request.fetch(origin + path, {
    method, ...(data === undefined ? {} : {data}), timeout: 20000,
    headers: {accept:'application/json', origin},
  })
  assert.equal(response.status(), expected, method + ' ' + path + ' HTTP ' + response.status())
  return response.json()
}
async function account(mobile = false) {
  const context = await browser.newContext({permissions:['camera','microphone'],viewport:mobile?{width:390,height:780}:{width:1000,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1})
  const username = 'smoketest-' + randomUUID().slice(0,12)
  const password = 'test-' + randomUUID()
  const a = {context,username,password,created:false}
  accounts.push(a)
  const created = await request(context,'POST','/api/auth/signup',{username,email:username+'@example.invalid',password},201)
  a.created = true
  assert.equal(created.user.username, username)
  await request(context,'POST','/api/auth/adult-confirmation',{},200)
  const passport = await request(context,'PUT','/api/chemistry/passport',{intent:'friendship',style:'thoughtful',interests:['tech','books','art','gaming','music']},200)
  assert.ok(passport.complete && passport.adultConfirmed)
  const relay = await request(context,'GET','/api/auth/turn',undefined,200)
  assert.ok(relay.iceServers?.some(s => s.username && s.credential && [].concat(s.urls).some(u => /^turns?:turn\.cloudflare\.com:/.test(u))), 'Authenticated Cloudflare relay missing')
  console.log('PASS: synthetic account and Cloudflare TURN credential issuance')
  const page = a.page = await context.newPage()
  // Force actual relay use in this synthetic test only; never alter application code or real clients.
  await page.addInitScript(() => {
    const Original = window.RTCPeerConnection
    window.__smokePeers = []
    window.RTCPeerConnection = new Proxy(Original, {
      construct(target, args) {
        const config = args[0] || {}
        const pc = new target({...config, iceTransportPolicy:'relay'})
        window.__smokePeers.push(pc)
        return pc
      }
    })
  })
  page.on('console', msg => {
    const value = msg.text()
    // Print only predefined diagnostic categories, not message content, credentials, IDs, or SDP.
    if (value.includes('introduction readiness')) console.log('Browser introduction readiness:', (value.match(/\b(auth-required|auth-unavailable|update-required|timeout|invalid-reply|disconnected|ready)\b/)||[])[1]||'unknown')
    if (value.includes('connect_error')) console.log('Browser Socket.IO connection error:', value.includes('AUTH_REQUIRED') ? 'account validation' : 'transport');
    if (value.includes('socket connected')) console.log('Browser Socket.IO connected')
    if (value.includes('transport upgraded')) console.log('Browser transport upgraded')
  })
  const layoutStart=Date.now()
  while(true) {
    await page.goto(origin+'/chat/video?themeId=music-memories',{waitUntil:'domcontentloaded',timeout:40000})
    if(await page.locator('[data-call-layout="video-first-v1"]').waitFor({timeout:12000}).then(()=>true,()=>false)) break
    if(Date.now()-layoutStart>150000) throw new Error('Video-first preview not yet deployed')
    await new Promise(resolve=>setTimeout(resolve,5000))
  }
  const find = page.getByRole('button',{name:'Find an introduction',exact:true})
  const tutorial = page.getByRole('dialog', { name: 'Start with common ground' })
  await tutorial.waitFor({state:'visible',timeout:30000})
  for (let i=0;i<3;i++) await page.getByRole('dialog').getByRole('button',{name:'Next',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Got it',exact:true}).click()
  await page.getByRole('heading',{name:'Before your first Vibe Room'}).waitFor({timeout:15000})
  await page.getByRole('checkbox',{name:'I have read and agree to follow these guidelines'}).check()
  await page.getByRole('button',{name:'I agree — continue',exact:true}).click()
  await page.getByRole('heading',{name:'Before your first Vibe Room'}).waitFor({state:'hidden'})
  console.log('PASS: first-time tutorial and safety acknowledgement')
  await find.waitFor({state:'visible',timeout:40000})
  await page.waitForFunction(() => window.__smokePeers?.some(p => p.getSenders().some(s=>s.track?.kind==='video') && p.getSenders().some(s=>s.track?.kind==='audio')), null, {timeout:40000})
  await page.waitForFunction(() => { const b=document.querySelector('button[aria-label="Find an introduction"]'); return b && !b.disabled }, null, {timeout:40000})
  console.log('PASS: authenticated socket and local media ready')
  return a
}
async function cleanup(a) {
  if (a.page) await a.page.close().catch(()=>{})
  if (a.created) {
    try {
      await request(a.context,'DELETE','/api/auth/account',{password:a.password},200)
      console.log('PASS: synthetic account deleted')
    } catch {
      console.error('Cleanup failed for synthetic test account '+a.username)
      process.exitCode=1
    }
  }
  await a.context.close().catch(()=>{})
}
async function media(page) {
  await page.waitForFunction(async () => {
    for (const pc of window.__smokePeers || []) {
      if (pc.connectionState !== 'connected') continue
      const stats = await pc.getStats()
      const reports = [...stats.values()]
      const inbound = kind => reports.some(s=>s.type==='inbound-rtp' && (s.kind===kind || s.mediaType===kind) && s.bytesReceived>0)
      const pair = reports.find(s=>s.type==='transport' && s.selectedCandidatePairId)
      const selected = pair && stats.get(pair.selectedCandidatePairId)
      const local = selected && stats.get(selected.localCandidateId)
      if (inbound('video') && inbound('audio') && local?.candidateType==='relay') return true
    }
    return false
  }, null, {timeout:60000})
}
async function waitForSignal() {
  const started = Date.now();
  while (Date.now() - started < 180000) {
    try {
      const r = await fetch('https://meetopia-signaling-v2.onrender.com/health', {signal:AbortSignal.timeout(15000)});
      const h = await r.json();
      if (r.ok && h.protocol === 3 && h.accountCheckTimeoutMs === 15000) {
        console.log('PASS: corrected signaling server is live');
        return;
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve,5000));
  }
  throw new Error('Corrected signaling deployment not live');
}
async function run() {
  await waitForSignal();
  browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']})
  try {
    const a=await account(true), b=await account(false)
    // Use the real focused button, including its disabled-state guard. The Netlify
    // preview toolbar can overlap the center of the bottom controls.
    for (const x of [a,b]) {
      const find=x.page.getByRole('button',{name:'Find an introduction',exact:true})
      await find.focus()
      await find.press('Enter')
      console.log('Introduction button activated')
    }
    const accept = x=>x.page.getByRole('button',{name:'Meet in the Vibe Room',exact:true})
    await Promise.all([accept(a).waitFor({timeout:35000}),accept(b).waitFor({timeout:35000})])
    // Never accept an introduction to an actual member.
    assert.ok(await a.page.getByText('Meet '+b.username,{exact:false}).isVisible(),'Unexpected introduction partner on A')
    assert.ok(await b.page.getByText('Meet '+a.username,{exact:false}).isVisible(),'Unexpected introduction partner on B')
    console.log('PASS: deployed browser matchmaking offered both synthetic accounts an introduction')
    await accept(a).click()
    await accept(b).click()
    await Promise.all([media(a.page),media(b.page)])
    console.log('PASS: actual bidirectional synthetic audio/video over Cloudflare TURN relay via deployed application')
    // Exercise one-drawer-at-a-time at the phone viewport.
    const p=a.page
    const activate=async locator=>{await locator.focus();await locator.press('Enter')}
    await p.getByRole('button',{name:/Music & Memories.*THE SPARK/i}).waitFor({timeout:15000})
    assert.equal(await p.getByRole('region',{name:'Meetopia Vibe Room'}).count(),0,'Activities must start collapsed')
    await activate(p.getByRole('button',{name:/Music & Memories.*THE SPARK/i}))
    const activity=p.getByRole('region',{name:'Meetopia Vibe Room'})
    await activity.waitFor()
    const bounds=await activity.boundingBox()
    assert.ok(bounds && bounds.height <= 780*0.53,'Activity drawer exceeds mobile height budget')
    await activate(p.getByRole('button',{name:'Chat',exact:true}))
    await p.getByRole('region',{name:'Chat',exact:true}).waitFor()
    assert.equal(await activity.count(),0,'Chat and activity drawers overlap')
    await p.getByPlaceholder('Type a message…').fill('Synthetic layout check')
    await activate(p.getByRole('button',{name:'Send message'}))
    await activate(b.page.getByRole('button',{name:'Chat',exact:true}))
    await b.page.getByText('Synthetic layout check',{exact:true}).waitFor({timeout:15000})
    await activate(p.getByRole('button',{name:'More options'}))
    await p.getByRole('region',{name:'More call options'}).waitFor()
    assert.equal(await p.getByRole('region',{name:'Chat',exact:true}).count(),0,'More and chat overlap')
    await activate(p.getByRole('button',{name:'Close call options'}))
    await Promise.all([media(a.page),media(b.page)])
    console.log('PASS: compact mobile activities, exclusive drawers, chat delivery, and uninterrupted media')
  } catch(e) {
    // Never dump page or network data: these contain real short-lived credentials.
    for (const a of accounts) if(a.page && !a.page.isClosed()) {
      const alert=await a.page.getByRole('alert').first().textContent({timeout:1500}).catch(()=>null)
      if(alert) console.log('Browser alert category:', ['update','session','server','connection','camera','introduction','passport','account'].find(x=>alert.toLowerCase().includes(x))||'other')
    }
    console.error('Smoke failure:',String(e.message).split('\n')[0].slice(0,250))
    process.exitCode=1
  } finally {
    for(const a of accounts) await cleanup(a)
    await browser.close()
  }
}
run().catch(()=>{console.error('Deployed smoke could not start');process.exitCode=1})
