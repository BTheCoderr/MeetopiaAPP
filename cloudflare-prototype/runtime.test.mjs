import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {fileURLToPath} from "node:url";
import {Miniflare} from "miniflare";

test("two-client Durable Object signaling on local workerd", {timeout:60000}, async t=>{
 const alpha=randomBytes(32).toString("hex"),beta=randomBytes(32).toString("hex");
 const mf=new Miniflare({modules:true,scriptPath:fileURLToPath(new URL("./worker.mjs",import.meta.url)),
  compatibilityDate:"2026-07-30",cf:false,bindings:{SYNTHETIC_ALPHA_SECRET:alpha,SYNTHETIC_BETA_SECRET:beta},
  durableObjects:{SYNTHETIC_ROOM:{className:"SyntheticRoom",useSQLite:true}}});
 const sockets=[];
 t.after(async()=>{for(const ws of sockets){try{ws.close(1000,"finished")}catch{}}await mf.dispose();});
 const base="http://localhost";
 const health=await mf.dispatchFetch(base+"/health");
 assert.equal(health.status,200);assert.equal((await health.json()).signalingEnabled,true);
 const upgrade=token=>mf.dispatchFetch(base+"/synthetic/socket",{headers:{Upgrade:"websocket",...(token?{Authorization:"Bearer "+token}:{})}});
 assert.equal((await upgrade(null)).status,401);
 assert.equal((await upgrade("invalid")).status,401);
 t.diagnostic("PASS unauthorized upgrades");
 function client(response){
  assert.equal(response.status,101);const ws=response.webSocket;assert.ok(ws);sockets.push(ws);
  const inbox=[];let closed=null;ws.addEventListener("message",e=>inbox.push(JSON.parse(e.data)));
  ws.addEventListener("close",e=>{closed=e.code});ws.accept();
  return {ws,inbox,get closed(){return closed},send:message=>ws.send(JSON.stringify(message))};
 }
 async function until(predicate,label){const deadline=Date.now()+5000;while(Date.now()<deadline){if(predicate())return;await new Promise(r=>setTimeout(r,20));}assert.fail("Timed out: "+label);}
 const A=client(await upgrade(alpha));await until(()=>A.inbox.some(m=>m.type==="waiting"),"first seat");
 assert.equal((await upgrade(alpha)).status,409);t.diagnostic("PASS duplicate seat rejected");
 const B=client(await upgrade(beta));
 await until(()=>A.inbox.some(m=>m.type==="introduction")&&B.inbox.some(m=>m.type==="introduction"),"two seats");
 t.diagnostic("PASS two authenticated clients");
 const offer={type:"offer",payload:{type:"offer",sdp:"synthetic offer"}};
 A.send(offer);await until(()=>A.inbox.some(m=>m.code==="not_allowed"),"zero consent");assert.ok(!B.inbox.some(m=>m.type==="offer"));
 A.send({type:"accept"});A.send(offer);await until(()=>A.inbox.filter(m=>m.code==="not_allowed").length===2,"one consent");assert.ok(!B.inbox.some(m=>m.type==="offer"));
 t.diagnostic("PASS pre-consent and one-sided consent denied");
 B.send({type:"accept"});await until(()=>A.inbox.some(m=>m.type==="consented")&&B.inbox.some(m=>m.type==="consented"),"mutual consent");
 t.diagnostic("PASS mutual consent");
 A.send(offer);B.send({type:"answer",payload:{type:"answer",sdp:"synthetic answer"}});A.send({type:"ice",payload:{candidate:"synthetic candidate"}});
 await until(()=>B.inbox.some(m=>m.type==="offer")&&A.inbox.some(m=>m.type==="answer")&&B.inbox.some(m=>m.type==="ice"),"signal relay");
 assert.deepEqual(B.inbox.find(m=>m.type==="offer"),offer);t.diagnostic("PASS offer answer ICE relay (synthetic payloads, not media)");
 A.ws.close(1000,"test");await until(()=>B.inbox.some(m=>m.type==="peer-left")&&B.closed!==null,"disconnect");t.diagnostic("PASS peer disconnect");
 const C=client(await upgrade(alpha));await until(()=>C.inbox.some(m=>m.type==="waiting"),"new seat");
 for(let i=0;i<65;i++)C.send({type:"invalid"});
 await until(()=>C.closed===1008,"rate limit");t.diagnostic("PASS rate limit");
});
