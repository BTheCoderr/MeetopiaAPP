import test from "node:test";
import assert from "node:assert/strict";
import {createHmac,randomBytes} from "node:crypto";
import {fileURLToPath} from "node:url";
import {Miniflare,Response} from "miniflare";

test("signed room admission, actual alarm rechecks, fail-closed moderation and outage",{timeout:145000},async t=>{
 const secret=randomBytes(32).toString("hex");let mode="active";const requests=[];const bindings=Object.fromEntries(["alpha","beta","gamma"].map(id=>[id,randomBytes(32).toString("base64url")]));
 const mf=new Miniflare({modules:true,scriptPath:fileURLToPath(new URL("./guarded-room-harness.mjs",import.meta.url)),compatibilityDate:"2026-07-30",cf:false,bindings:{EDGE_ROOM_MODE:"local-test",EDGE_AUTH_MODE:"staging",EDGE_ACCOUNT_API_ORIGIN:"https://staging.example.test",EDGE_ALLOWED_STAGING_ORIGIN:"https://staging.example.test",EDGE_AUTH_SECRET:secret},durableObjects:{MATCH_QUEUE:{className:"SyntheticMatchQueue",useSQLite:true},GUARDED_ROOM:{className:"GuardedRoom",useSQLite:true}},serviceBindings:{EDGE_TEST_ACCOUNT_API:async req=>{
  requests.push({authMatches:req.headers.get("Authorization")==="Bearer "+secret,path:new URL(req.url).pathname});
  assert.ok(req.headers.get("Authorization")==="Bearer "+secret,"mock authorization mismatch");
  assert.equal(new URL(req.url).pathname,"/api/internal/signaling/edge-account");
  const p=await req.json();if(mode==="outage")return new Response("offline",{status:503});
  if(mode==="redirect")return new Response(null,{status:302,headers:{Location:"https://unexpected.example.test"}});
  return Response.json({active:!(["suspended","logout"].includes(mode)&&p.userId==="beta")&&!(mode==="blocked"&&p.peerId)&&p.version===3&&p.sessionBinding===bindings[p.userId],passport:{intent:"dating",style:"balanced",interests:["music","books"]},sessionExpiresAt:Date.now()+600000});
 }}});
 const sockets=[];t.after(async()=>{for(const ws of sockets){try{ws.close(1000,"done")}catch{}}await mf.dispose()});
 const rpc=async(op,id,invitationId)=>(await mf.dispatchFetch("http://localhost/queue",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,id,invitationId})})).json();
 const token=(id,overrides={})=>{const body=Buffer.from(JSON.stringify({aud:"meetopia-edge-staging",sessionBinding:bindings[id],sub:id,accountVersion:3,exp:Date.now()+120000,adultConfirmed:true,blocked:[],passport:{intent:"dating",style:"balanced",interests:["music","books"]},...overrides})).toString("base64url");return body+"."+createHmac("sha256",secret).update(body).digest("base64url");};
 const room=(id,tok)=>mf.dispatchFetch("http://localhost/room?"+new URLSearchParams({room:id}),{headers:{Upgrade:"websocket",Authorization:"Bearer "+tok}});
 async function create(){
  await rpc("join","alpha");const {invitation}=await rpc("join","beta");
  await rpc("answer","alpha",invitation.id);await rpc("answer","beta",invitation.id);return invitation.id;
 }
 async function client(res){assert.equal(res.status,101,res.status===101?"":await res.text());const ws=res.webSocket;assert.ok(ws);sockets.push(ws);const inbox=[];let closed=null;ws.addEventListener("message",e=>inbox.push(JSON.parse(e.data)));ws.addEventListener("close",e=>{closed=e.code});ws.accept();return {ws,inbox,get closed(){return closed},send:m=>ws.send(JSON.stringify(m))};}
 async function until(fn,ms=5000){const deadline=Date.now()+ms;while(Date.now()<deadline){if(fn())return;await new Promise(r=>setTimeout(r,30));}assert.fail("timeout");}
 const offer={type:"offer",payload:{type:"offer",sdp:"synthetic"}};
 async function pair(id,overrides={}){
  const A=await client(await room(id,token("alpha",overrides))),B=await client(await room(id,token("beta",overrides)));
  await until(()=>A.inbox.some(m=>m.type==="introduction")&&B.inbox.some(m=>m.type==="introduction"));
  A.send({type:"accept"});B.send({type:"accept"});
  await until(()=>A.inbox.some(m=>m.type==="consented")&&B.inbox.some(m=>m.type==="consented"));
  A.send(offer);await until(()=>B.inbox.some(m=>m.type==="offer"));return [A,B];
 }
 let id=await create();
 mode="redirect";assert.equal((await room(id,token("alpha"))).status,403);mode="active";
 assert.equal((await room(id,"invalid")).status,403);
 assert.equal((await room(id,token("gamma"))).status,403);
 assert.equal((await room(id,token("alpha",{adultConfirmed:false}))).status,403);
 assert.equal((await room(id,token("alpha",{accountVersion:2}))).status,403);
 let A,B;try{[A,B]=await pair(id);}catch(e){t.diagnostic("mock calls: "+JSON.stringify(requests));throw e;}
 mode="suspended";await until(()=>A.closed===1008&&B.closed===1008,25000);
 assert.ok(A.inbox.some(m=>m.type==="account-restricted"));
 await rpc("leave","alpha");mode="active";id=await create();[A,B]=await pair(id);
 mode="outage";await until(()=>A.closed===1008&&B.closed===1008,25000);
 for(const reason of ["logout","blocked"]){await rpc("leave","alpha");mode="active";id=await create();[A,B]=await pair(id);mode=reason;await until(()=>A.closed===1008&&B.closed===1008,25000);}
 await rpc("leave","alpha");mode="active";id=await create();[A,B]=await pair(id,{exp:Date.now()+5000});
 await until(()=>A.closed===1008&&B.closed===1008,12000);
 await rpc("leave","alpha");id=await create();const oldExpiry=Date.now()+6000;[A,B]=await pair(id,{exp:oldExpiry});
 A.send({type:"refresh-token",token:token("alpha")});B.send({type:"refresh-token",token:token("beta")});
 await until(()=>A.inbox.some(m=>m.type==="token-renewed")&&B.inbox.some(m=>m.type==="token-renewed"));
 await new Promise(r=>setTimeout(r,Math.max(0,oldExpiry-Date.now()+200)));
 assert.equal(A.closed,null);assert.equal(B.closed,null);
 const n=B.inbox.filter(m=>m.type==="offer").length;A.send(offer);await until(()=>B.inbox.filter(m=>m.type==="offer").length>n);
 A.send({type:"refresh-token",token:token("alpha",{sessionBinding:bindings.beta,exp:Date.now()+240000})});
 await until(()=>A.closed===1008&&B.closed===1008);
 t.diagnostic("PASS idle alarms revoke both peers after suspension, API outage, logout, new block and expiry; renewal and wrong-session rejection");
});
