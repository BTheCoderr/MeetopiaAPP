import test from "node:test";
import assert from "node:assert/strict";
import {createHmac,randomBytes} from "node:crypto";
import {verifyMeetopiaToken,accountAllowed,authorizePair,leaseValid,refreshIdentity} from "./account-auth.mjs";
const secret=randomBytes(32).toString("hex"),now=100000;
const env={EDGE_AUTH_MODE:"staging",EDGE_ACCOUNT_API_ORIGIN:"https://staging.example.test",EDGE_ALLOWED_STAGING_ORIGIN:"https://staging.example.test",SOCKET_AUTH_SECRET:secret};
const payload=(id="alpha",overrides={})=>({sub:id,accountVersion:3,exp:now+300000,adultConfirmed:true,blocked:[],passport:{intent:"dating",style:"balanced",interests:["music","books"]},...overrides});
const token=(p,key=secret)=>{const body=Buffer.from(JSON.stringify(p)).toString("base64url");return body+"."+createHmac("sha256",key).update(body).digest("base64url");};
const identity=async(id,overrides)=>verifyMeetopiaToken(token(payload(id,overrides)),secret,now);
const ok=async()=>Response.json({active:true});
test("Node HMAC format interoperates with Web Crypto; invalid claims fail closed",async()=>{
 assert.equal((await identity("alpha")).id,"alpha");
 for(const p of [payload("alpha",{exp:now}),payload("alpha",{exp:now+999999}),payload("alpha",{adultConfirmed:false}),payload("alpha",{accountVersion:-1}),payload("alpha",{type:"direct-call"}),payload("alpha",{passport:null}),payload("alpha",{blocked:null})])assert.equal(await verifyMeetopiaToken(token(p),secret,now),null);
 assert.equal(await verifyMeetopiaToken(token(payload(),"wrong"),secret,now),null);
 assert.equal(await verifyMeetopiaToken(token(payload())+".extra",secret,now),null);
 assert.equal(await verifyMeetopiaToken(token(payload()),"",now),null);
});
test("authoritative account checks use existing API; error and invalid configuration deny",async()=>{
 const a=await identity("alpha");
 const fetcher=async(url,init)=>{assert.equal(url,env.EDGE_ACCOUNT_API_ORIGIN+"/api/internal/signaling/account");assert.equal(init.method,"POST");assert.equal(init.redirect,"manual");assert.deepEqual(JSON.parse(init.body),{userId:"alpha",version:3});assert.equal(init.headers.Authorization,"Bearer "+secret);return Response.json({active:true})};
 assert.equal(await accountAllowed(a,env,fetcher),true);
 assert.equal(await accountAllowed(a,env,async()=>Response.json({active:false})),false);
 assert.equal(await accountAllowed(a,env,async()=>{throw Error("network")}),false);
 assert.equal(await accountAllowed(a,{...env,EDGE_AUTH_MODE:"production"},ok),false);
 assert.equal(await accountAllowed(a,{...env,EDGE_ACCOUNT_API_ORIGIN:"https://meetopia-live.netlify.app",EDGE_ALLOWED_STAGING_ORIGIN:"https://meetopia-live.netlify.app"},ok),false);
 assert.equal(await accountAllowed(a,env,async()=>new Response("no",{status:401})),false);
 assert.equal(await accountAllowed(a,env,async()=>new Response(null,{status:302,headers:{Location:"https://unexpected.example.test"}})),false);
});
test("pair lease requires both active accounts, two-way block check and compatible passports",async()=>{
 const a=await identity("alpha"),b=await identity("beta");
 const opts={fetcher:ok,now:()=>now};
 const lease=await authorizePair(a,b,env,opts);
 assert.deepEqual(lease,{allowed:true,validUntil:now+15000});assert.equal(leaseValid(lease,now+14999),true);assert.equal(leaseValid(lease,now+15000),false);
 for(const other of [a,await identity("beta",{blocked:["alpha"]}),await identity("beta",{passport:{intent:"friendship",style:"balanced",interests:["music","books"]}})])assert.deepEqual(await authorizePair(a,other,env,opts),{allowed:false});
 assert.deepEqual(await authorizePair(await identity("alpha",{blocked:["beta"]}),b,env,opts),{allowed:false});
 const denyBeta=async(url,init)=>Response.json({active:JSON.parse(init.body).userId!=="beta"});
 assert.deepEqual(await authorizePair(a,b,env,{...opts,fetcher:denyBeta}),{allowed:false});
 assert.deepEqual(await authorizePair(a,b,env,{...opts,fetcher:async()=>{throw Error("offline")}}),{allowed:false});
});
test("refresh cannot switch account or moderation version",async()=>{
 const a=await identity("alpha");
 assert.equal((await refreshIdentity(a,token(payload("alpha",{blocked:["beta"]})),env,now)).blocked[0],"beta");
 assert.equal(await refreshIdentity(a,token(payload("beta")),env,now),null);
 assert.equal(await refreshIdentity(a,token(payload("alpha",{accountVersion:4})),env,now),null);
});
