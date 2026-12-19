import {threadRpc} from "./connection-thread.mjs";
import {connectionPeer,directLease} from "./direct-call.mjs";
import { DurableObject } from "cloudflare:workers";
import { accountMode, accountFetch ,edgeAudience} from "./pilot-config.mjs";
import { verifyEdgeToken, edgeAccountState, authorizeEdgePair, leaseValid } from "./account-auth.mjs";
import { emptyQueue, prune, search, respond, cancel, THEMES } from "./matchmaking.mjs";

// One bounded staging pilot partition, across all themes. No public route,
// no production secret, no client-supplied account IDs or eligibility claims.
const sameSession=(a,b)=>Boolean(a&&b&&a.id===b.id&&a.accountVersion===b.accountVersion&&a.sessionBinding===b.sessionBinding);
const denied=()=>({code:"not_available"});
const initial=()=>({rev:0,queue:emptyQueue(),identities:[],grants:[],calls:[]});
const MAX_ACTIVE=20;
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
export class AccountMatchQueue extends DurableObject {
 fetcher=(url,init)=>accountFetch(this.env,url,init);
 #enabled(){return accountMode(this.env);}
 #read(now=Date.now()){
  const s=this.ctx.storage.kv.get("state")??initial();
  const live=s.identities.filter(x=>x.expiresAt>now), ids=new Set(live.map(x=>x.id));
  const q=prune(s.queue,now);
  const queue={waiting:q.waiting.filter(x=>ids.has(x.id)),invitations:q.invitations.filter(x=>x.members.every(id=>ids.has(id)))};
  const active=new Set([...queue.waiting.map(x=>x.id),...queue.invitations.flatMap(x=>x.members)]);
  return {...s,calls:(s.calls??[]).filter(c=>c.expiresAt>now&&c.caller.expiresAt>now),queue,identities:live.filter(x=>active.has(x.id)),grants:s.grants.filter(g=>g.expiresAt>now)};
 }
 async #commit(s){
  const raw=this.ctx.storage.kv.get("state")??initial();
  if(raw.rev!==s.rev)return false;
  const active=new Set([...s.queue.waiting.map(x=>x.id),...s.queue.invitations.flatMap(x=>x.members)]);
  const next={...s,rev:s.rev+1,identities:s.identities.filter(x=>active.has(x.id))};
  this.ctx.storage.kv.put("state",next);
  const times=[...next.queue.waiting,...next.queue.invitations,...next.grants,...(next.calls??[]),...next.identities].map(x=>x.expiresAt);
  if(times.length)await this.ctx.storage.setAlarm(Math.min(...times));else await this.ctx.storage.deleteAlarm();
  return true;
 }
 async #identity(token){
  if(!this.#enabled())return null;
  const identity=await verifyEdgeToken(token,this.env.EDGE_AUTH_SECRET,Date.now(),edgeAudience(this.env));
  if(!identity)return null;
  const state=await edgeAccountState(identity,undefined,this.env,this.fetcher);
  return state?{...identity,passport:state.passport,expiresAt:Math.min(identity.expiresAt,state.sessionExpiresAt)}:null;
 }
  #busy(s,id){return Boolean(this.#existing(s,id)||(s.calls??[]).some(c=>c.caller.id===id||c.calleeId===id));}
 #existing(s,id){return s.identities.find(x=>x.id===id)??s.grants.flatMap(g=>g.identities).find(x=>x.id===id);}
 #view(s,id){
  const grant=s.grants.find(g=>g.identities.some(i=>i.id===id));
  if(grant)return {code:"room_active",roomId:grant.id,admissionExpiresAt:grant.admissionExpiresAt};
  const inv=s.queue.invitations.find(i=>i.members.includes(id));
  if(inv)return {code:"offered",invitation:{id:inv.id,themeId:inv.themeId,sharedInterests:inv.sharedInterests,expiresAt:inv.expiresAt,accepted:inv.accepted.includes(id)}};
  return {code:s.queue.waiting.some(x=>x.id===id)?"searching":"idle"};
 }
 async join(token,theme){
  const identity=await this.#identity(token);
  if(!identity||!THEMES.has(theme))return denied();
  const s=this.#read(),previous=this.#existing(s,identity.id);
  if(previous)return sameSession(previous,identity)?this.#view(s,identity.id):denied();
  if((s.calls??[]).some(c=>c.caller.id===identity.id||c.calleeId===identity.id))return denied();
  if(s.identities.length+s.grants.length*2>=MAX_ACTIVE)return {code:"queue_full"};
  const now=Date.now();
  const rejected=new Set();
  const choose=()=>search(s.queue,{id:identity.id,eligible:true,passport:identity.passport},theme,{now,inviteId:crypto.randomUUID(),canIntroduce:(_,b)=>!rejected.has(b)});
  let selected=choose();
  // Limit authoritative pair lookups per request. Never commit an unchecked match.
  for(let attempt=0;selected.result.code==="offered";attempt++){
   if(attempt===3)return {code:"retry"};
   const id=selected.result.invitation.members.find(x=>x!==identity.id);
   const other=s.identities.find(x=>x.id===id);
   const lease=await authorizeEdgePair(identity,other,this.env,{fetcher:this.fetcher});
   if(leaseValid(lease))break;
   rejected.add(id);selected=choose();
  }
  if(!["searching","offered"].includes(selected.result.code))return {code:selected.result.code};
  if(identity.expiresAt<=Date.now()||(selected.result.invitation&&selected.result.invitation.expiresAt<=Date.now()))return denied();
  const next={...s,queue:selected.queue,identities:[...s.identities,identity]};
  if(!await this.#commit(next))return {code:"retry"};
  return this.#view(next,identity.id);
 }
 async threadActivity(token,connectionId,typing){
  if(!this.#enabled()||this.env.EDGE_THREAD_ENABLED!=="true"||typeof typing!=="boolean"&&typing!==undefined)return denied();
  const i=await verifyEdgeToken(token,this.env.EDGE_AUTH_SECRET,Date.now(),edgeAudience(this.env));if(!i)return denied();
  const verified=await threadRpc(token,{connectionId,action:"presence"},this.env,this.fetcher);
  if(verified.code!=="ok")return denied();
  const now=Date.now(),key="threadTyping",old=this.ctx.storage.kv.get(key)??[];
  const live=old.filter(x=>x.expiresAt>now);
  if(typing!==undefined){
   const next=live.filter(x=>x.id!==i.id||x.connectionId!==connectionId);
   if(typing)next.push({id:i.id,connectionId,expiresAt:Math.min(now+4000,i.expiresAt)});
   if(next.length)this.ctx.storage.kv.put(key,next.slice(-200));else this.ctx.storage.kv.delete(key);
  }
  return {code:"ok",online:verified.online===true,typing:live.some(x=>x.id===verified.peerId&&x.connectionId===connectionId)};
 }
 async directInvite(token,connectionId){
  const i=await this.#identity(token);if(!i)return denied();
  const peer=await connectionPeer(i,connectionId,this.env,this.fetcher);if(!peer)return denied();
  const s=this.#read();
  if(this.#busy(s,i.id)||this.#busy(s,peer)||(s.calls??[]).length>=10)return denied();
  const call={id:crypto.randomUUID(),connectionId,caller:i,calleeId:peer,expiresAt:Math.min(Date.now()+30000,i.expiresAt)};
  return await this.#commit({...s,calls:[...(s.calls??[]),call]})?{code:"calling",callId:call.id,expiresAt:call.expiresAt}:{code:"retry"};
 }
 async directStatus(token){
  const i=await this.#identity(token);if(!i||this.env.EDGE_DIRECT_CALL_ENABLED!=="true")return denied();
  const s=this.#read(),g=s.grants.find(g=>g.connectionId&&g.identities.some(x=>sameSession(x,i)));
  if(g)return {code:"room_active",roomId:g.id,connectionId:g.connectionId};
  const c=(s.calls??[]).find(c=>sameSession(c.caller,i)||c.calleeId===i.id);
  if(!c)return {code:"idle"};
  const peer=await connectionPeer(i,c.connectionId,this.env,this.fetcher);
  if(peer!==(c.caller.id===i.id?c.calleeId:c.caller.id))return denied();
  return {code:c.caller.id===i.id?"calling":"incoming",callId:c.id,connectionId:c.connectionId,expiresAt:c.expiresAt};
 }
 async directAnswer(token,callId,accept){
  const i=await this.#identity(token);if(!i||typeof accept!=="boolean"||this.env.EDGE_DIRECT_CALL_ENABLED!=="true")return denied();
  const s=this.#read(),c=(s.calls??[]).find(c=>c.id===callId&&c.calleeId===i.id);
  if(!c)return denied();
  const lease=await directLease(c.caller,i,c.connectionId,this.env,this.fetcher);
  if(!leaseValid(lease)||c.expiresAt<=Date.now())return denied();
  const next={...s,calls:s.calls.filter(x=>x.id!==c.id)};
  if(accept)next.grants=[...s.grants,{id:c.id,connectionId:c.connectionId,identities:[c.caller,i],admissionExpiresAt:Date.now()+30000,expiresAt:Date.now()+600000,claimed:[]}];
  return await this.#commit(next)?(accept?{code:"approved",roomId:c.id}:{code:"declined"}):{code:"retry"};
 }
 async directCancel(token,callId){
  const i=await this.#identity(token);if(!i||this.env.EDGE_DIRECT_CALL_ENABLED!=="true")return denied();
  const s=this.#read(),c=(s.calls??[]).find(c=>c.id===callId&&sameSession(c.caller,i));
  if(!c)return denied();
  return await this.#commit({...s,calls:s.calls.filter(x=>x.id!==c.id)})?{code:"cancelled"}:{code:"retry"};
 }
 async status(token){
  const i=await this.#identity(token);if(!i)return denied();
  const s=this.#read(),previous=this.#existing(s,i.id);
  return previous&&!sameSession(previous,i)?denied():this.#view(s,i.id);
 }
 async answer(token,invitationId,accept){
  const i=await this.#identity(token);if(!i||typeof accept!=="boolean")return denied();
  const s=this.#read(),inv=s.queue.invitations.find(v=>v.id===invitationId&&v.members.includes(i.id));
  if(!inv||!sameSession(this.#existing(s,i.id),i))return denied();
  const other=s.identities.find(x=>x.id===inv.members.find(id=>id!==i.id));
  const lease=accept?await authorizeEdgePair(i,other,this.env,{fetcher:this.fetcher}):{allowed:false};
  if(inv.expiresAt<=Date.now())return denied();
  const next=respond(s.queue,i.id,invitationId,accept,{now:Date.now(),canIntroduce:()=>!accept||leaseValid(lease)});
  const identities=s.identities.map(x=>x.id===i.id?i:x);
  const updated={...s,queue:next.queue,identities};
  if(next.result.code==="approved"){
   const now=Date.now();
   updated.grants=[...s.grants,{id:inv.id,themeId:inv.themeId,identities:inv.members.map(id=>identities.find(x=>x.id===id)),admissionExpiresAt:now+30000,expiresAt:now+600000,claimed:[]}];
  }
  if(!await this.#commit(updated))return {code:"retry"};
  return next.result.code==="approved"?{code:"approved",roomId:inv.id}: {code:next.result.code};
 }
 async leave(token){
  const i=await this.#identity(token);if(!i)return denied();
  const s=this.#read(),previous=this.#existing(s,i.id);
  if(previous&&!sameSession(previous,i))return denied();
  const next={...s,calls:(s.calls??[]).filter(c=>!sameSession(c.caller,i)&&c.calleeId!==i.id),queue:cancel(s.queue,i.id,Date.now()),grants:s.grants.filter(g=>!g.identities.some(x=>x.id===i.id))};
  return await this.#commit(next)?{code:"cancelled"}:{code:"retry"};
 }
 // Internal call from trusted room adapter. Never expose this method publicly.
 async claimRoom(token,roomId){
  const i=await this.#identity(token);if(!i)return denied();
  const s=this.#read(),g=s.grants.find(g=>g.id===roomId&&g.identities.some(x=>sameSession(x,i)));
  if(!g||g.admissionExpiresAt<=Date.now()||g.claimed.includes(i.id))return denied();
  const other=g.identities.find(x=>x.id!==i.id);
  const lease=g.connectionId?await directLease(i,other,g.connectionId,this.env,this.fetcher):await authorizeEdgePair(i,other,this.env,{fetcher:this.fetcher});
  if(!leaseValid(lease)||g.admissionExpiresAt<=Date.now())return denied();
  const next={...s,grants:s.grants.map(x=>x.id===g.id?{...x,claimed:[...x.claimed,i.id]}:x)};
  if(!await this.#commit(next))return {code:"retry"};
  return {code:"admitted",role:g.identities[0].id===i.id?"alpha":"beta",expires:g.expiresAt,themeId:g.themeId,connectionId:g.connectionId,identity:i};
 }
 // A browser cannot set an Authorization header on a WebSocket. Issue a
 // short-lived, one-use opaque ticket through the authenticated HTTP API.
 async issueTicket(token,roomId){
  const i=await this.#identity(token);if(!i)return denied();
  const s=this.#read(),g=s.grants.find(g=>g.id===roomId&&g.identities.some(x=>sameSession(x,i)));
  if(!g||g.admissionExpiresAt<=Date.now()||g.claimed.includes(i.id))return denied();
  const other=g.identities.find(x=>x.id!==i.id);
  const lease=g.connectionId?await directLease(i,other,g.connectionId,this.env,this.fetcher):await authorizeEdgePair(i,other,this.env,{fetcher:this.fetcher});
  if(!leaseValid(lease)||g.admissionExpiresAt<=Date.now())return denied();
  const ticket=hex(crypto.getRandomValues(new Uint8Array(32))),hash=await digest(ticket);
  const expiresAt=Math.min(Date.now()+15000,g.admissionExpiresAt,i.expiresAt,lease.validUntil);
  if(expiresAt<=Date.now())return denied();
  const next={...s,grants:s.grants.map(x=>x.id===g.id?{...x,tickets:[...(x.tickets??[]).filter(t=>t.identity.id!==i.id&&t.expiresAt>Date.now()),{hash,identity:i,expiresAt}]}:x)};
  if(!await this.#commit(next))return {code:"retry"};
  return {code:"ticket",ticket,expiresAt};
 }
 async redeemTicket(ticket,roomId){
  if(!this.#enabled()||typeof ticket!=="string"||!/^[0-9a-f]{64}$/.test(ticket))return denied();
  const hash=await digest(ticket),s=this.#read(),g=s.grants.find(g=>g.id===roomId);
  const t=g?.tickets?.find(t=>t.hash===hash);
  if(!g||!t||t.expiresAt<=Date.now()||g.admissionExpiresAt<=Date.now()||g.claimed.includes(t.identity.id)||!g.identities.some(i=>sameSession(i,t.identity)))return denied();
  const i=t.identity,other=g.identities.find(x=>x.id!==i.id);
  const lease=g.connectionId?await directLease(i,other,g.connectionId,this.env,this.fetcher):await authorizeEdgePair(i,other,this.env,{fetcher:this.fetcher});
  if(!leaseValid(lease)||t.expiresAt<=Date.now()||g.admissionExpiresAt<=Date.now())return denied();
  const next={...s,grants:s.grants.map(x=>x.id===g.id?{...x,claimed:[...x.claimed,i.id],tickets:(x.tickets??[]).filter(t=>t.identity.id!==i.id)}:x)};
  if(!await this.#commit(next))return {code:"retry"};
  return {code:"admitted",role:g.identities[0].id===i.id?"alpha":"beta",expires:g.expiresAt,themeId:g.themeId,connectionId:g.connectionId,identity:i};
 }
 async roomAllowed(identity,roomId){
  if(!this.#enabled())return false;
  const g=this.#read().grants.find(x=>x.id===roomId&&x.identities.some(i=>sameSession(i,identity)));
  return Boolean(g&&g.claimed.includes(identity.id));
 }
 async alarm(){await this.#commit(this.#read());}
}
