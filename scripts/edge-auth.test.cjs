const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {NextRequest}=require('next/server');
const root=path.join(__dirname,'..');
function load(p,overrides={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,p),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,Buffer,process,require:n=>overrides[n]||require(n)});return exports;}
test('staging edge API binds login session, checks current moderation/adult/passport and both block directions',async()=>{
 const original={...process.env};Object.assign(process.env,{MEETOPIA_DEPLOY_ENV:'staging',EDGE_AUTH_ENABLED:'true',EDGE_PILOT_USER_IDS:'alpha,beta',EDGE_AUTH_SECRET:'local-test-only-edge-key-32-characters',SOCKET_AUTH_SECRET:'different-local-key'});
 try{
 const helper=load('src/lib/edgeAuth.ts'),chemistry=load('src/lib/chemistryPassport.ts');
 const key=helper.edgeSecret(),session={id:'test-session-not-real',userId:'alpha',expiresAt:new Date(Date.now()+600000)};
 const user={id:'alpha',moderationStatus:'ACTIVE',moderationVersion:3,adultConfirmedAt:new Date(),chemistryIntent:'dating',chemistryStyle:'balanced',chemistryInterests:['music','books'],sessions:[session],blocksMade:[]};
 let blocked=false;
 const tx={user:{findUnique:async()=>user},block:{findFirst:async({where})=>{assert.equal(JSON.stringify(where.OR),JSON.stringify([{blockerId:'alpha',blockedId:'beta'},{blockerId:'beta',blockedId:'alpha'}]));return blocked?{id:'block'}:null}}};
 const prisma={...tx,$transaction:async fn=>fn(tx)};
 const overrides={'@/lib/edgeAuth':helper,'@/lib/prisma':{prisma},'@/lib/chemistryPassport':chemistry,'@/lib/auth/session':{getSession:async id=>id===session.id?session:null}};
 const issue=load('src/app/api/auth/edge-token/route.ts',overrides),check=load('src/app/api/internal/signaling/edge-account/route.ts',overrides);
 const tokenReq=()=>new NextRequest('https://staging.example.test/api/auth/edge-token',{headers:{Cookie:'meetopia_session='+session.id}});
 process.env.EDGE_PILOT_USER_IDS='beta';assert.equal((await issue.GET(tokenReq())).status,403);
 process.env.EDGE_PILOT_USER_IDS='';assert.equal((await issue.GET(tokenReq())).status,403);
 process.env.EDGE_PILOT_USER_IDS='alpha,beta';const res=await issue.GET(tokenReq());assert.equal(res.status,200);
 const {token}=await res.json(),p=JSON.parse(Buffer.from(token.split('.')[0],'base64url').toString());
 assert.equal(p.aud,'meetopia-edge-staging');assert.equal(p.sessionBinding,helper.bindEdgeSession(key,'alpha',session.id));assert.ok(!JSON.stringify(p).includes(session.id));
 const req=(body,authorized=true)=>new NextRequest('https://staging.example.test/api/internal/signaling/edge-account',{method:'POST',headers:{'Content-Type':'application/json',...(authorized?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body)});
 const body={userId:'alpha',version:3,sessionBinding:p.sessionBinding,peerId:'beta'};
 assert.equal((await check.POST(req(body,false))).status,401);
 assert.equal((await (await check.POST(req(body))).json()).active,true);
 process.env.EDGE_PILOT_USER_IDS='alpha';assert.equal((await (await check.POST(req(body))).json()).active,false);
 process.env.EDGE_PILOT_USER_IDS='beta';assert.equal((await (await check.POST(req(body))).json()).active,false);
 process.env.EDGE_PILOT_USER_IDS='alpha,alpha,beta';assert.equal((await (await check.POST(req(body))).json()).active,false);
 process.env.EDGE_PILOT_USER_IDS='alpha,beta';
 blocked=true;assert.equal((await (await check.POST(req(body))).json()).active,false);blocked=false;
 user.sessions=[];assert.equal((await (await check.POST(req(body))).json()).active,false);user.sessions=[session];
 user.adultConfirmedAt=null;assert.equal((await (await check.POST(req(body))).json()).active,false);user.adultConfirmedAt=new Date();
 user.moderationVersion=4;assert.equal((await (await check.POST(req(body))).json()).active,false);user.moderationVersion=3;
 process.env.MEETOPIA_DEPLOY_ENV='production';assert.equal((await check.POST(req(body))).status,404);
 process.env.EDGE_PRODUCTION_PILOT_ENABLED='true';process.env.EDGE_PRODUCTION_PILOT_USER_IDS='';assert.equal((await issue.GET(tokenReq())).status,403);
 process.env.EDGE_PRODUCTION_PILOT_USER_IDS='alpha,beta';const prod=await issue.GET(tokenReq());assert.equal(prod.status,200);assert.equal(JSON.parse(Buffer.from((await prod.json()).token.split('.')[0],'base64url')).aud,'meetopia-edge-production');
 }finally{for(const k of Object.keys(process.env))if(!(k in original))delete process.env[k];Object.assign(process.env,original);}
});
