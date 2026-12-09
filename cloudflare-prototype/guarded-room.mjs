import {connectionPeer,directLease} from "./direct-call.mjs";
import {startVibe,applyVibe,vibeSnapshot} from "./vibe-state.mjs";
import { DurableObject } from "cloudflare:workers";
import { accountMode, accountFetch, localMode ,edgeAudience,accountPartition} from "./pilot-config.mjs";
import { verifyEdgeToken, edgeAccountState, authorizeEdgePair, refreshEdgeIdentity, leaseValid } from "./account-auth.mjs";
import { validSignal, rateLimit, canRelay } from "./policy.mjs";

// Local test class only. The mock service binding is required, with no live network fallback.
export class GuardedRoom extends DurableObject {
 sockets(){return this.ctx.getWebSockets().filter(s=>s.readyState===1&&s.deserializeAttachment()?.expires>0);}
 state(s){return s.deserializeAttachment();}
 send(s,m){try{s.send(JSON.stringify(m));}catch{this.revoke("transport-error");}}
 fetcher=(url,init)=>accountFetch(this.env,url,init);
 enabled(){return localMode(this.env); }
 socketHeaders(){return {};}
 async admission(req,partition,roomId){
  const token=req.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const identity=await verifyEdgeToken(token,this.env.EDGE_AUTH_SECRET,Date.now(),edgeAudience(this.env));
  if(!identity||!await edgeAccountState(identity,undefined,this.env,this.fetcher))return {};
  const grant=await this.env.MATCH_QUEUE.getByName(partition).claimRoom(identity.id,roomId);
  return {identity,grant};
 }
 queueAllowed(s){return this.env.MATCH_QUEUE.getByName(s.partition).roomAllowed(s.identity.id,s.roomId);}
 async fetch(req){
  if(!this.enabled()||req.headers.get("Upgrade")!=="websocket")return new Response(null,{status:403});
  const u=new URL(req.url),partition=u.searchParams.get("partition"),roomId=u.searchParams.get("room");
  if(!partition||!roomId||this.env.GUARDED_ROOM.idFromName(partition+":"+roomId).toString()!==this.ctx.id.toString()||this.ctx.storage.kv.get("closed"))return new Response(null,{status:403});
  const {identity,grant}=await this.admission(req,partition,roomId);
  if(!identity||!grant)return Response.json({code:"admission_denied"},{status:403});
  if(grant.code!=="admitted"||grant.expires<=Date.now()||identity.expiresAt<=Date.now()||this.ctx.storage.kv.get("closed"))return Response.json({code:"room_denied"},{status:403});
  const active=this.sockets();
  if(active.length>=2||active.some(s=>this.state(s).role===grant.role))return new Response(null,{status:409});
  const p=new WebSocketPair(),ws=p[1],now=Date.now();
  this.ctx.acceptWebSocket(ws);
  ws.serializeAttachment({identity,partition,roomId,role:grant.role,themeId:grant.themeId,connectionId:grant.connectionId,accepted:false,roomExpires:grant.expires,expires:Math.min(grant.expires,identity.expiresAt),window:now,count:0});
  this.send(ws,{type:"waiting"});
  await this.recheck();
  return new Response(null,{status:101,webSocket:p[0],headers:this.socketHeaders()});
 }
 revoke(reason){
  this.ctx.storage.kv.put("closed",true);
  this.ctx.storage.kv.delete("lease");
  this.ctx.storage.kv.delete("vibe");
  this.ctx.storage.kv.delete("vibeVotes");
  this.ctx.storage.kv.delete("savedConnection");
  this.ctx.storage.kv.delete("savingConnection");
  for(const s of this.sockets()){
   s.serializeAttachment({...this.state(s),expires:0,accepted:false});
   try{s.send(JSON.stringify({type:"account-restricted",reason}));s.close(1008,"access ended");}catch{}
  }
 }
 async recheck(){
  if(this.ctx.storage.kv.get("closed"))return;
  const sockets=this.sockets(),states=sockets.map(s=>this.state(s));
  if(!states.length){await this.ctx.storage.deleteAlarm();return;}
  const now=Date.now();
  if(states.some(s=>s.expires<=now)){this.revoke("expired");await this.ctx.storage.deleteAlarm();return;}
  // Stale async checks cannot overwrite a later check or token refresh.
  const epoch=(this.ctx.storage.kv.get("checkEpoch")??0)+1;
  this.ctx.storage.kv.put("checkEpoch",epoch);
  try{
  const queues=await Promise.all(states.map(s=>this.queueAllowed(s)));
  let lease={allowed:false};
  if(queues.every(Boolean)){
   if(states.length===2)lease=states[0].connectionId?await directLease(states[0].identity,states[1].identity,states[0].connectionId,this.env,this.fetcher):await authorizeEdgePair(states[0].identity,states[1].identity,this.env,{fetcher:this.fetcher});
   else if(states[0].connectionId){const s=states[0];if(await connectionPeer(s.identity,s.connectionId,this.env,this.fetcher))lease={allowed:true,validUntil:Math.min(Date.now()+15000,s.expires)};}
   else {const account=await edgeAccountState(states[0].identity,undefined,this.env,this.fetcher);if(account)lease={allowed:true,validUntil:Math.min(Date.now()+15000,states[0].expires,account.sessionExpiresAt)};}
  }
  const current=this.sockets();
  if(this.ctx.storage.kv.get("closed")||this.ctx.storage.kv.get("checkEpoch")!==epoch)return;
  // Concurrent second admission triggers its own check. Never apply a stale snapshot.
  if(current.length!==sockets.length||sockets.some(s=>!current.includes(s)))return;
  const end=Math.min(lease.validUntil??0,...states.map(s=>s.expires));
  if(!lease.allowed||end<=Date.now()){this.revoke("authorization-revoked");await this.ctx.storage.deleteAlarm();return;}
  if(states.length===2){
   this.ctx.storage.kv.put("lease",{allowed:true,validUntil:end});
   for(const s of sockets)this.send(s,{type:"authorization-lease",validForMs:Math.max(0,end-Date.now())});
   if(!this.ctx.storage.kv.get("introduced")){
    this.ctx.storage.kv.put("introduced",true);
    for(const s of sockets){const peer=sockets.find(other=>other!==s);this.send(s,{type:"introduction",peerUserId:this.state(peer).identity.id});}
   }
  }
  // Renew ahead of expiry so a healthy client does not lose its lease during I/O.
  await this.ctx.storage.setAlarm(end-Date.now()>6000?end-5000:end);
  }catch{if(this.ctx.storage.kv.get("checkEpoch")===epoch){this.revoke("authorization-unavailable");await this.ctx.storage.deleteAlarm();}}
 }
 async alarm(){await this.recheck();}
 async webSocketMessage(ws,raw){
  if(this.ctx.storage.kv.get("closed"))return;
  const state=this.state(ws),now=Date.now();
  if(!state||state.expires<=now){this.revoke("expired");return;}
  if(typeof raw!=="string"||raw.length>32000){this.revoke("invalid-message");return;}
  const next=rateLimit(state,now);ws.serializeAttachment(next);
  if(next.count>60){this.revoke("rate-limited");return;}
  let m;try{m=JSON.parse(raw);}catch{return this.send(ws,{type:"error",code:"bad_json"});}
  if(!m||typeof m!=="object"||Array.isArray(m))return this.send(ws,{type:"error",code:"invalid"});
  if(m.type==="leave"||m.type==="decline"){this.revoke("peer-left");return;}
  if(m.type==="refresh-token"){
   if(next.refreshing||typeof m.token!=="string"){this.revoke("invalid-refresh");return;}
   ws.serializeAttachment({...next,refreshing:true});
   const identity=await refreshEdgeIdentity(next.identity,m.token,this.env);
   const current=this.state(ws);
   if(this.ctx.storage.kv.get("closed")||!current?.refreshing)return;
   if(!identity||current.expires<=Date.now()){this.revoke("invalid-refresh");return;}
   ws.serializeAttachment({...current,refreshing:false,identity,expires:Math.min(current.roomExpires,identity.expiresAt)});
   await this.recheck();
   if(!this.ctx.storage.kv.get("closed"))this.send(ws,{type:"token-renewed",expiresAt:identity.expiresAt});
   return;
  }
  if(!leaseValid(this.ctx.storage.kv.get("lease"),now))return this.send(ws,{type:"error",code:"authorization_required"});
  const peer=this.sockets().find(s=>s!==ws),ps=peer?this.state(peer):null;
  if(m.type==="accept"&&ps){
   const accepted={...next,accepted:true};ws.serializeAttachment(accepted);
   if(canRelay(accepted,ps,now)){
    if(next.accepted)return;
    this.send(ws,{type:"consented",offerer:accepted.role==="alpha"});this.send(peer,{type:"consented",offerer:ps.role==="alpha"});
    if(!accepted.connectionId&&this.env.EDGE_VIBE_ENABLED==="true"&&accepted.themeId===ps.themeId){
     const vibe=startVibe(accepted.roomId,accepted.themeId);
     if(vibe){this.ctx.storage.kv.put("vibe",vibe);this.broadcastVibe(vibe);}
    }
   }
   return;
  }
  if(typeof m.type==="string"&&m.type.startsWith("vibe-room-")){
   if(this.env.EDGE_VIBE_ENABLED!=="true"||!canRelay(next,ps,now))return this.send(ws,{type:"error",code:"not_allowed"});
   const updated=applyVibe(this.ctx.storage.kv.get("vibe"),next.role,m);
   if(!updated)return this.send(ws,{type:"error",code:"invalid_vibe_action"});
   this.ctx.storage.kv.put("vibe",updated);this.broadcastVibe(updated);return;
  }
  if(m.type==="vibe-tap"){
   if(this.env.EDGE_MUTUAL_VIBE_ENABLED!=="true"||!canRelay(next,ps,now)||m.sessionId!==next.roomId)return this.send(ws,{type:"error",code:"not_allowed"});
   const vibe=this.ctx.storage.kv.get("vibe");
   if(!vibe?.completed||!vibe.finalCreation)return this.send(ws,{type:"error",code:"invalid_vibe_action"});
   const votes=[...new Set([...(this.ctx.storage.kv.get("vibeVotes")??[]),next.role])];
   this.ctx.storage.kv.put("vibeVotes",votes);
   this.send(ws,{type:"vibe-recorded"});
   const saved=this.ctx.storage.kv.get("savedConnection");
   if(saved)return this.send(ws,{type:"mutual-vibe",connectionId:saved});
   if(votes.length!==2||this.ctx.storage.kv.get("savingConnection"))return;
   this.ctx.storage.kv.put("savingConnection",true);
   try{
    const pair=[next.identity,ps.identity], lease=await authorizeEdgePair(...pair,this.env,{fetcher:this.fetcher});
    if(this.ctx.storage.kv.get("closed")||!leaseValid(lease)||!this.sockets().includes(ws)||!this.sockets().includes(peer))return;
    const res=await this.fetcher(this.env.EDGE_ACCOUNT_API_ORIGIN+"/api/internal/signaling/edge-mutual-vibe",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+this.env.EDGE_AUTH_SECRET,"Content-Type":"application/json"},body:JSON.stringify({members:pair.map(({id,accountVersion,sessionBinding})=>({id,accountVersion,sessionBinding})),creation:vibe.finalCreation}),signal:AbortSignal.timeout(5000)});
    if(res.status!==200)throw Error("save failed");
    const result=await res.json();
    if(typeof result.connectionId!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(result.connectionId))throw Error("invalid save result");
    if(!this.ctx.storage.kv.get("closed")){
     this.ctx.storage.kv.put("savedConnection",result.connectionId);
     for(const s of this.sockets())this.send(s,{type:"mutual-vibe",connectionId:result.connectionId});
    }
   }catch{if(!this.ctx.storage.kv.get("closed"))for(const s of this.sockets())this.send(s,{type:"error",code:"connection_save_failed"});}
   finally{this.ctx.storage.kv.delete("savingConnection");}
   return;
  }
  if(m.type==="room-chat"){
   if(next.connectionId||!canRelay(next,ps,now)||typeof m.content!=="string"||!m.content.trim()||m.content.length>1000)return this.send(ws,{type:"error",code:"not_allowed"});
   // Content is never persisted in Durable Object storage. Ignore client IDs,
   // timestamps and sender claims; assign them at the trusted room.
   const event={type:"room-chat",id:crypto.randomUUID(),content:m.content.trim(),createdAt:now};
   this.send(peer,{...event,mine:false});this.send(ws,{...event,mine:true});return;
  }
  if(validSignal(m)&&canRelay(next,ps,now))return this.send(peer,{type:m.type,payload:m.payload});
  this.send(ws,{type:"error",code:"not_allowed"});
 }
 broadcastVibe(vibe){for(const s of this.sockets())this.send(s,{type:"vibe-room-state",payload:vibeSnapshot(vibe,this.state(s).role)});}
 async webSocketClose(){this.revoke("peer-left");await this.ctx.storage.deleteAlarm();}
 async webSocketError(){this.revoke("transport-error");await this.ctx.storage.deleteAlarm();}
}

export class AccountGuardedRoom extends GuardedRoom {
 enabled(){return accountMode(this.env); }
 socketHeaders(){return {"Sec-WebSocket-Protocol":"meetopia-edge-v1"};}
 async admission(req,partition,roomId){
  if(partition!==accountPartition(this.env))return {};
  const protocols=(req.headers.get("Sec-WebSocket-Protocol")??"").split(",").map(x=>x.trim());
  if(protocols.length!==2||protocols[0]!=="meetopia-edge-v1"||!/^ticket\.[0-9a-f]{64}$/.test(protocols[1]))return {};
  const grant=await this.env.ACCOUNT_QUEUE.getByName(partition).redeemTicket(protocols[1].slice(7),roomId);
  return {identity:grant.identity,grant};
 }
 queueAllowed(s){return this.env.ACCOUNT_QUEUE.getByName(s.partition).roomAllowed(s.identity,s.roomId);}
}
