'use strict'
const assert=require('node:assert/strict')
const {randomBytes,randomUUID,createHash,createHmac}=require('node:crypto')
const {PrismaClient}=require('@prisma/client')
if(process.env.MEETOPIA_DEPLOY_ENV!=='ci'||process.env.MEETOPIA_DISPOSABLE_DB!=='yes'||!/^postgresql:\/\/postgres:postgres@(?:localhost|127\.0\.0\.1):5432\/meetopia(?:\?|$)/.test(process.env.DATABASE_URL||''))throw Error('Disposable CI only')
const prisma=new PrismaClient(),base='http://127.0.0.1:3100'
const secret=process.env.MEETOPIA_EMAIL_AUTH_SECRET
assert.ok(secret?.length>=32)
const hash=v=>createHash('sha256').update(v).digest('hex')
const codeHash=(id,code)=>createHmac('sha256',secret).update('meetopia-email-code:'+id+':'+code).digest('hex')
const ids=[]
const post=(path,body,cookie)=>fetch(base+'/api/auth/email/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:'meetopia_session='+cookie}:{})},body:JSON.stringify(body)})
async function wait(){for(let i=0;i<80;i++){try{if((await fetch(base+'/')).ok)return}catch{}await new Promise(r=>setTimeout(r,750))}throw Error('CI web unavailable')}
async function member(verified=false){const name='ci-email-'+randomUUID();const u=await prisma.user.create({data:{username:name,email:name+'@example.invalid',password:'unusable-ci-password',emailVerifiedAt:verified?new Date():null}});ids.push(u.id);const s=await prisma.session.create({data:{id:randomBytes(32).toString('hex'),token:randomBytes(32).toString('hex'),userId:u.id,expiresAt:new Date(Date.now()+3600000)}});return {...u,cookie:s.id}}
async function seed(u,purpose,extra={}){const token=randomBytes(32).toString('hex'),code='841062';await prisma.user.update({where:{id:u.id},data:{emailAuthLinkHash:hash(token),emailAuthCodeHash:codeHash(u.id,code),emailAuthExpiresAt:new Date(Date.now()+600000),emailAuthPurpose:purpose,emailAuthSessionHash:purpose==='verify'?hash(u.cookie):null,emailAuthVersion:u.moderationVersion,emailAuthAttempts:0,...extra}});return {token,code}}
async function run(){
 await wait()
 const a=await member(),b=await member(true)
 // Generic request response for unverified and nonexistent accounts, no challenge issued.
 const x=await post('request',{purpose:'signin',email:a.email}),y=await post('request',{purpose:'signin',email:'missing@example.invalid'})
 assert.equal(x.status,200);assert.deepEqual(await x.json(),await y.json())
 assert.equal((await prisma.user.findUnique({where:{id:a.id}})).emailAuthLinkHash,null)
 assert.equal((await post('request',{purpose:'verify'})).status,401)
 assert.equal((await post('request',{purpose:'verify'},a.cookie)).status,200)
 assert.ok((await prisma.user.findUnique({where:{id:a.id}})).emailAuthLinkHash)
 let challenge=await seed(a,'verify')
 assert.equal((await post('redeem',{purpose:'verify',token:challenge.token},b.cookie)).status,400)
 assert.equal((await post('redeem',{purpose:'verify',code:challenge.code},a.cookie)).status,200)
 assert.ok((await prisma.user.findUnique({where:{id:a.id}})).emailVerifiedAt)
 assert.equal((await post('redeem',{purpose:'verify',token:challenge.token},a.cookie)).status,400)
 challenge=await seed(a,'signin')
 const results=await Promise.all([post('redeem',{purpose:'signin',token:challenge.token}),post('redeem',{purpose:'signin',token:challenge.token})])
 assert.deepEqual(results.map(r=>r.status).sort(),[200,400])
 const cookie=results.find(r=>r.status===200).headers.get('set-cookie')
 assert.match(cookie,/meetopia_session=[a-f0-9]{64}/)
 assert.match(cookie,/httponly/i)
 assert.equal((await fetch(base+'/api/auth/profile',{headers:{Cookie:cookie.split(';')[0]}})).status,200)
 challenge=await seed(a,'signin')
 for(let i=0;i<5;i++)assert.equal((await post('redeem',{purpose:'signin',email:a.email,code:'000000'})).status,400)
 assert.equal((await post('redeem',{purpose:'signin',email:a.email,code:challenge.code})).status,400)
 challenge=await seed(a,'signin',{emailAuthExpiresAt:new Date(Date.now()-1000)})
 assert.equal((await post('redeem',{purpose:'signin',token:challenge.token})).status,400)
 challenge=await seed(a,'signin')
 await prisma.user.update({where:{id:a.id},data:{moderationStatus:'SUSPENDED',moderationVersion:{increment:1}}})
 assert.equal((await post('redeem',{purpose:'signin',token:challenge.token})).status,400)
 console.log('PASS: email verification session binding, verified-only sign-in, atomic replay rejection, session cookie, wrong-code lockout, expiry and suspension.')
}
run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{try { await prisma.session.deleteMany({where:{userId:{in:ids}}}); await prisma.user.deleteMany({where:{id:{in:ids}}}) } finally { await prisma.$disconnect() }})
