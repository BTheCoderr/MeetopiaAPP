const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const {NextRequest}=require('next/server')
function load(p,overrides={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,Buffer,process,require:n=>overrides[n]||require(n)});return exports}
test('thread data is scoped to authorized Connection and persisted sender/receiver',async()=>{
 const old={...process.env};Object.assign(process.env,{MEETOPIA_DEPLOY_ENV:'staging',EDGE_AUTH_ENABLED:'true',EDGE_DIRECT_CALL_ENABLED:'true',EDGE_THREAD_ENABLED:'true',EDGE_AUTH_SECRET:'e'.repeat(40),SOCKET_AUTH_SECRET:'s'.repeat(40),EDGE_PILOT_USER_IDS:'alpha,beta,outsider'})
 try{
 const auth=load('src/lib/edgeAuth.ts'),key=auth.edgeSecret();let blocked=false,query,updates=0
 const tx={connection:{findFirst:async({where})=>where.OR.some(o=>Object.values(o)[0]==='alpha')?{id:'conn',userAId:'alpha',userBId:'beta'}:null},user:{findMany:async()=>['alpha','beta'].map(id=>({id,moderationStatus:'ACTIVE',moderationVersion:3,adultConfirmedAt:new Date(),sessions:[{id:'session-'+id,expiresAt:new Date(Date.now()+60000)}]})),findUnique:async()=>({lastSeenAt:new Date()}),update:async()=>{updates++}},block:{findFirst:async()=>blocked?{}:null},message:{findMany:async args=>{query=args;return[]},findFirst:async args=>{query=args;return null}}}
 const route=load('src/app/api/internal/signaling/edge-connection/route.ts',{'@/lib/edgeAuth':auth,'@/lib/prisma':{prisma:{$transaction:async fn=>fn(tx)}}})
 const body={connectionId:'conn',userId:'alpha',version:3,sessionBinding:auth.bindEdgeSession(key,'alpha','session-alpha')}
 const req=b=>new NextRequest('https://example.invalid/api',{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify({...body,...b})})
 assert.equal((await route.POST(req({op:'snapshot'}))).status,200);assert.equal(query.where.OR.length,2);assert.equal(query.take,100)
 assert.equal((await route.POST(req({op:'message',messageId:'foreign'}))).status,403);assert.equal(query.where.senderId,'alpha');assert.equal(query.where.receiverId,'beta')
 assert.equal((await route.POST(req({op:'read',messageIds:['msg']}))).status,200);assert.equal(query.where.senderId,'beta');assert.equal(query.where.receiverId,'alpha')
 assert.equal((await route.POST(req({op:'heartbeat'}))).status,200);assert.equal(updates,1)
 blocked=true;assert.equal((await route.POST(req({op:'snapshot'}))).status,403);assert.equal((await route.POST(req({op:'presence'}))).status,403)
 }finally{for(const k of Object.keys(process.env))if(!(k in old))delete process.env[k];Object.assign(process.env,old)}
})
