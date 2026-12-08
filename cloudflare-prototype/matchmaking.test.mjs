import test from "node:test";
import assert from "node:assert/strict";
import {comparePassports,emptyQueue,search,respond,cancel,prune} from "./matchmaking.mjs";
const now=1000, allow=()=>true, ctx={now,inviteId:"invite-1",canIntroduce:allow};
const member=(id,interests=["music","books"],intent="dating",style="balanced")=>({id,eligible:true,passport:{intent,style,interests}});
const join=(q,m,t="music-memories",c=ctx)=>search(q,m,t,c);
test("compatibility matches the existing passport scoring",()=>{
 assert.deepEqual(comparePassports(member("a").passport,member("b").passport),{sharedInterests:["music","books"],score:25});
 assert.equal(comparePassports(member("a").passport,member("b",["music","books"],"friendship").passport),null);
 assert.equal(comparePassports(member("a").passport,member("b",["fitness","food"]).passport),null);
 assert.equal(comparePassports(member("a").passport,member("b",["music","books"],"open").passport).score,23);
});
test("valid theme, eligible user and one search per identity",()=>{
 assert.equal(join(emptyQueue(),member("a"),"unknown").result.code,"invalid_member_or_theme");
 assert.equal(join(emptyQueue(),{...member("a"),eligible:false}).result.code,"invalid_member_or_theme");
 const a=join(emptyQueue(),member("a"));assert.equal(a.result.code,"searching");
 assert.equal(join(a.queue,member("a")).result.code,"already_searching");
 assert.equal(join(a.queue,member("b"),"curious-minds").result.code,"searching");
});
test("highest compatible score selected, blocked candidates excluded",()=>{
 let q=join(emptyQueue(),member("a",["music","food"])).queue;
 q=join(q,member("b"),"music-memories",{...ctx,canIntroduce:()=>false}).queue;
 const matched=join(q,member("c"));assert.deepEqual(matched.result.invitation.members,["c","b"]);
 const blocked=join(q,member("c"),"music-memories",{...ctx,canIntroduce:(a,b)=>b!=="b"});
 assert.deepEqual(blocked.result.invitation.members,["c","a"]);
});
test("two distinct current members must accept; replay, expiry, block and cancel denied",()=>{
 const q=join(join(emptyQueue(),member("a")).queue,member("b")).queue;
 const c={now,canIntroduce:allow};
 assert.equal(respond(q,"other","invite-1",true,c).result.code,"not_available");
 const one=respond(q,"a","invite-1",true,c);assert.equal(one.result.code,"recorded");
 assert.equal(respond(one.queue,"a","invite-1",true,c).result.code,"recorded");
 const both=respond(one.queue,"b","invite-1",true,c);assert.equal(both.result.code,"approved");
 assert.equal(respond(both.queue,"b","invite-1",true,c).result.code,"not_available");
 assert.equal(respond(q,"a","invite-1",false,c).result.code,"declined");
 assert.equal(respond(q,"a","invite-1",true,{...c,canIntroduce:()=>false}).result.code,"cancelled");
 assert.equal(respond(q,"a","invite-1",true,{...c,now:now+30000}).result.code,"not_available");
 assert.equal(cancel(q,"a",now).invitations.length,0);
 assert.equal(prune(join(emptyQueue(),member("a")).queue,now+90000).waiting.length,0);
});
