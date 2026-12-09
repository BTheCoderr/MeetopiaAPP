import test from "node:test";
import assert from "node:assert/strict";
import {createHmac,randomBytes} from "node:crypto";
import {verifyEdgeToken,verifyMeetopiaToken,edgeAccountState,authorizeEdgePair,refreshEdgeIdentity} from "./account-auth.mjs";
const secret=randomBytes(32).toString("hex"),now=100000,passport={intent:"dating",style:"balanced",interests:["music","books"]};
const env={EDGE_AUTH_MODE:"staging",EDGE_AUTH_SECRET:secret,EDGE_ACCOUNT_API_ORIGIN:"https://staging.example.test",EDGE_ALLOWED_STAGING_ORIGIN:"https://staging.example.test"};
const payload=(id,overrides={})=>({aud:"meetopia-edge-staging",sub:id,accountVersion:3,sessionBinding:randomBytes(32).toString("base64url"),exp:now+120000,adultConfirmed:true,blocked:[],passport,...overrides});
const signed=p=>{const body=Buffer.from(JSON.stringify(p)).toString("base64url");return body+"."+createHmac("sha256",secret).update(body).digest("base64url");};
const a=await verifyEdgeToken(signed(payload("alpha")),secret,now),b=await verifyEdgeToken(signed(payload("beta")),secret,now);
const ok=async()=>Response.json({active:true,passport,sessionExpiresAt:now+200000});
test("edge audience and session binding mandatory; legacy verifier rejects edge token",async()=>{
 const p=payload("alpha");
 assert.ok(await verifyEdgeToken(signed(p),secret,now));
 assert.equal(await verifyMeetopiaToken(signed(p),secret,now),null);
 assert.equal(await verifyEdgeToken(signed({...p,aud:undefined}),secret,now),null);
 assert.equal(await verifyEdgeToken(signed({...p,sessionBinding:"invalid"}),secret,now),null);
});
test("authoritative pair check sends both session bindings and peer IDs, never follows redirects",async()=>{
 const calls=[];
 const fetcher=async(url,init)=>{assert.equal(url,env.EDGE_ACCOUNT_API_ORIGIN+"/api/internal/signaling/edge-account");assert.equal(init.redirect,"manual");assert.equal(init.headers.Authorization,"Bearer "+secret);calls.push(JSON.parse(init.body));return ok();};
 assert.deepEqual(await authorizeEdgePair(a,b,env,{fetcher,now:()=>now}),{allowed:true,validUntil:now+15000});
 assert.deepEqual(calls,[{userId:"alpha",version:3,sessionBinding:a.sessionBinding,peerId:"beta"},{userId:"beta",version:3,sessionBinding:b.sessionBinding,peerId:"alpha"}]);
 for(const fetcher of [async()=>Response.json({active:false}),async()=>new Response(null,{status:302}),async()=>{throw Error("offline")},async()=>Response.json({active:true,passport,sessionExpiresAt:now}),async()=>Response.json({active:true,passport:{...passport,intent:"friendship"},sessionExpiresAt:now+200000})]){
  // The last response is compatible with itself: test a one-sided changed passport separately below.
  if(fetcher===undefined)continue;
  const result=await edgeAccountState(a,"beta",env,fetcher,()=>now);
  if(result)assert.equal(result.passport.intent,"friendship");
  else assert.equal(result,null);
 }
 assert.deepEqual(await authorizeEdgePair(a,b,env,{now:()=>now,fetcher:async(_,init)=>Response.json({active:JSON.parse(init.body).userId!=="beta",passport,sessionExpiresAt:now+200000})}),{allowed:false});
 assert.deepEqual(await authorizeEdgePair(a,b,env,{now:()=>now,fetcher:async(_,init)=>Response.json({active:true,passport:{...passport,intent:JSON.parse(init.body).userId==="beta"?"friendship":"dating"},sessionExpiresAt:now+200000})}),{allowed:false});
 assert.equal(await edgeAccountState(a,"beta",{...env,SOCKET_AUTH_SECRET:secret},ok,()=>now),null);
});
test("renewal bound to same user, session and moderation version and extends expiry",async()=>{
 const p=payload("alpha",{sessionBinding:a.sessionBinding,exp:now+240000});
 assert.ok(await refreshEdgeIdentity(a,signed(p),env,now));
 for(const change of [{sub:"beta"},{sessionBinding:b.sessionBinding},{accountVersion:4},{exp:a.expiresAt}])assert.equal(await refreshEdgeIdentity(a,signed({...p,...change}),env,now),null);
});

test("production and staging token audiences cannot cross even with the same test signing key",async()=>{
 const p=payload("alpha",{aud:"meetopia-edge-production"});
 assert.equal(await verifyEdgeToken(signed(p),secret,now),null);
 assert.ok(await verifyEdgeToken(signed(p),secret,now,"meetopia-edge-production"));
 assert.equal(await verifyEdgeToken(signed(payload("alpha")),secret,now,"meetopia-edge-production"),null);
});
