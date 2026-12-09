const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const {NextRequest}=require('next/server')
function load(p,overrides={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,Buffer,process,require:n=>overrides[n]||require(n)});return exports}
test('direct call authorization denies outsiders, blocked accounts and revoked sessions',async()=>{
 const old={...process.env};Object.assign(process.env,{MEETOPIA_DEPLOY_ENV:'staging',EDGE_AUTH_ENABLED:'true',EDGE_DIRECT_CALL_ENABLED:'true',EDGE_AUTH_SECRET:'e'.repeat(40),SOCKET_AUTH_SECRET:'s'.repeat(40),EDGE_PILOT_USER_IDS:'alpha,beta,outsider'})
 try{
 const auth=load('src/lib/edgeAuth.ts'),key=auth.edgeSecret();let blocked=false,active=true,session=true
 const tx={connection:{findFirst:async({where})=>where.OR.some(o=>Object.values(o)[0]==='alpha'||Object.values(o)[0]==='beta')?{id:'conn',userAId:'alpha',userBId:'beta'}:null},user:{findMany:async()=>['alpha','beta'].map(id=>({id,moderationStatus:active?'ACTIVE':'SUSPENDED',moderationVersion:3,adultConfirmedAt:new Date(),sessions:session?[{id:'session-'+id,expiresAt:new Date(Date.now()+60000)}]:[]}))},block:{findFirst:async()=>blocked?{}:null}}
 const route=load('src/app/api/internal/signaling/edge-connection/route.ts',{'@/lib/edgeAuth':auth,'@/lib/prisma':{prisma:{$transaction:async(fn)=>fn(tx)}}})
 const body={connectionId:'conn',userId:'alpha',version:3,sessionBinding:auth.bindEdgeSession(key,'alpha','session-alpha')}
 const req=(b=body,k=key)=>new NextRequest('https://example.invalid/api/internal/signaling/edge-connection',{method:'POST',headers:{Authorization:'Bearer '+k},body:JSON.stringify(b)})
 assert.equal((await route.POST(req(body,'wrong'))).status,401)
 assert.equal((await route.POST(req({...body,userId:'outsider'}))).status,403)
 blocked=true;assert.equal((await route.POST(req())).status,403);blocked=false
 active=false;assert.equal((await route.POST(req())).status,403);active=true
 session=false;assert.equal((await route.POST(req())).status,403);session=true
 const res=await route.POST(req());assert.equal(res.status,200);assert.equal((await res.json()).peerId,'beta')
 process.env.EDGE_DIRECT_CALL_ENABLED='false';assert.equal((await route.POST(req())).status,404)
 }finally{for(const k of Object.keys(process.env))if(!(k in old))delete process.env[k];Object.assign(process.env,old)}
})
