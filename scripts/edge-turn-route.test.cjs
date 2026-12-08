const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const {NextRequest}=require('next/server')
function load(p,overrides={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,Buffer,process,require:n=>overrides[n]||require(n)});return exports}
test('TURN API denies signed-out, unapproved, suspended and underage staging users',async()=>{
 const original={...process.env}
 Object.assign(process.env,{MEETOPIA_DEPLOY_ENV:'staging',MEETOPIA_STAGING_DB_PROVIDER:'render',EDGE_AUTH_ENABLED:'true',EDGE_AUTH_SECRET:'e'.repeat(40),SOCKET_AUTH_SECRET:'s'.repeat(40),EDGE_PILOT_USER_IDS:'alpha,beta',EDGE_PILOT_TURN_APPROVED:'true',EDGE_PILOT_TURN_MODE:'static',TURN_URLS:'turn:relay.example.invalid:3478',TURN_STATIC_USERNAME:'fixture',TURN_STATIC_CREDENTIAL:'fixture-password'})
 try{
  let session={userId:'alpha'},user={moderationStatus:'ACTIVE',adultConfirmedAt:new Date()}
  const route=load('src/app/api/auth/turn/route.ts',{'@/lib/auth/session':{getSession:async()=>session},'@/lib/prisma':{prisma:{user:{findUnique:async()=>user}}},'@/lib/edgeAuth':load('src/lib/edgeAuth.ts'),'@/lib/turnCredentials':load('src/lib/turnCredentials.ts')})
  const req=()=>new NextRequest('https://stage.example.invalid/api/auth/turn',{headers:{Cookie:'meetopia_session=fixture'}})
  assert.equal((await route.GET(new NextRequest('https://stage.example.invalid/api/auth/turn'))).status,401)
  session.userId='gamma';assert.equal((await route.GET(req())).status,403)
  session.userId='alpha';user.moderationStatus='SUSPENDED';assert.equal((await route.GET(req())).status,403)
  user.moderationStatus='ACTIVE';user.adultConfirmedAt=null;assert.equal((await route.GET(req())).status,403)
  user.adultConfirmedAt=new Date();const res=await route.GET(req());assert.equal(res.status,200);assert.match(res.headers.get('Cache-Control'),/no-store/);assert.equal((await res.json()).iceServers[0].credential,'fixture-password')
  process.env.EDGE_PILOT_TURN_APPROVED='false';assert.equal((await (await route.GET(req())).json()).iceServers.length,0)
  process.env.EDGE_AUTH_ENABLED='false';assert.equal((await route.GET(req())).status,403)
 }finally{for(const k of Object.keys(process.env))if(!(k in original))delete process.env[k];Object.assign(process.env,original)}
})
