const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const {NextRequest}=require('next/server')
function load(p,overrides={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,Buffer,process,require:n=>overrides[n]||require(n)});return exports}
test('mutual Vibe persistence requires trusted Worker, live sessions and both unblocked active accounts',async()=>{
 const old={...process.env};Object.assign(process.env,{MEETOPIA_DEPLOY_ENV:'staging',EDGE_AUTH_ENABLED:'true',EDGE_MUTUAL_VIBE_ENABLED:'true',EDGE_AUTH_SECRET:'e'.repeat(40),SOCKET_AUTH_SECRET:'s'.repeat(40),EDGE_PILOT_USER_IDS:'alpha,beta'})
 try{
 const auth=load('src/lib/edgeAuth.ts'),key=auth.edgeSecret();let blocked=false,active=true,writes=0
 const tx={user:{findUnique:async({where})=>({moderationStatus:active?'ACTIVE':'SUSPENDED',moderationVersion:3,adultConfirmedAt:new Date(),sessions:[{id:'session-'+where.id,expiresAt:new Date(Date.now()+60000)}]})},block:{findFirst:async()=>blocked?{}:null},vibe:{upsert:async()=>{writes++}},connection:{upsert:async()=>{writes++;return{id:'connection'}}},sharedCreation:{upsert:async()=>{writes++}}}
 const route=load('src/app/api/internal/signaling/edge-mutual-vibe/route.ts',{'@/lib/edgeAuth':auth,'@/lib/sharedCreation':load('src/lib/sharedCreation.ts'),'@/lib/prisma':{prisma:{$transaction:async(fn,opts)=>{assert.equal(opts.isolationLevel,'Serializable');return fn(tx)}}}})
 const body={members:['alpha','beta'].map(id=>({id,accountVersion:3,sessionBinding:auth.bindEdgeSession(key,id,'session-'+id)})),creation:{themeId:'music-memories',activity:'playlist',setting:'park'}}
 const req=(b=body,k=key)=>new NextRequest('https://example.invalid/api/internal/signaling/edge-mutual-vibe',{method:'POST',headers:{Authorization:'Bearer '+k},body:JSON.stringify(b)})
 assert.equal((await route.POST(req(body,'wrong'))).status,401)
 assert.equal((await route.POST(req({...body,members:[body.members[0],body.members[0]]}))).status,403)
 assert.equal((await route.POST(req({...body,creation:{...body.creation,activity:'injected'}}))).status,400)
 blocked=true;assert.equal((await route.POST(req())).status,403);blocked=false
 active=false;assert.equal((await route.POST(req())).status,403);active=true
 assert.equal(writes,0);const res=await route.POST(req());assert.equal(res.status,200);assert.equal((await res.json()).connectionId,'connection');assert.equal(writes,4)
 process.env.EDGE_MUTUAL_VIBE_ENABLED='false';assert.equal((await route.POST(req())).status,404)
 }finally{for(const k of Object.keys(process.env))if(!(k in old))delete process.env[k];Object.assign(process.env,old)}
})
