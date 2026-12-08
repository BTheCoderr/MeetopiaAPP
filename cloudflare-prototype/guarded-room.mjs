import { DurableObject } from "cloudflare:workers";
import { verifyMeetopiaToken, accountAllowed, authorizePair, leaseValid } from "./account-auth.mjs";
import { validSignal, rateLimit, canRelay } from "./policy.mjs";

// Local test class only. The mock service binding is required, with no live network fallback.
export class GuardedRoom extends DurableObject {
 sockets(){return this.ctx.getWebSockets().filter(s=>s.readyState===1&&s.deserializeAttachment()?.expires>0);}
 state(s){return s.deserializeAttachment();}
 send(s,m){try{s.send(JSON.stringify(m));}catch{this.revoke("transport-error");}}
 fetcher=(url,init)=>this.env.EDGE_TEST_ACCOUNT_API.fetch(url,init);
 async fetch(req){
  if(this.env.EDGE_ROOM_MODE!=="local-test"||!this.env.EDGE_TEST_ACCOUNT_API||req.headers.get("Upgrade")!=="websocket")return new Response(null,{status:403});
  const u=new URL(req.url),partition=u.searchParams.get("partition"),roomId=u.searchParams.get("room");
  if(!partition||!roomId||this.env.GUARDED_ROOM.idFromName(partition+":"+roomId).toString()!==this.ctx.id.toString()||this.ctx.storage.kv.get("closed"))return new Response(null,{status:403});
  const token=req.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const identity=await verifyMeetopiaToken(token,this.env.SOCKET_AUTH_SECRET);
  if(!identity)return Response.json({code:"invalid_token"},{status:403});
  if(!await accountAllowed(identity,this.env,this.fetcher))return Response.json({code:"account_denied"},{status:403});
  const grant=await this.env.MATCH_QUEUE.getByName(partition).claimRoom(identity.id,roomId);
  if(grant.code!=="admitted"||grant.expires<=Date.now()||identity.expiresAt<=Date.now()||this.ctx.storage.kv.get("closed"))return Response.json({code:"room_denied"},{status:403});
  const active=this.sockets();
  if(active.length>=2||active.some(s=>this.state(s).role===grant.role))return new Response(null,{status:409});
  const p=new WebSocketPair(),ws=p[1],now=Date.now();
  this.ctx.acceptWebSocket(ws);
  ws.serializeAttachment({identity,partition,roomId,role:grant.role,accepted:false,expires:Math.min(grant.expires,identity.expiresAt),window:now,count:0});
  this.send(ws,{type:"waiting"});
  await this.recheck();
  return new Response(null,{status:101,webSocket:p[0]});
 }
 revoke(reason){
  this.ctx.storage.kv.put("closed",true);
  this.ctx.storage.kv.delete("lease");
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
  // No lease until both currently connected identities pass the same check.
  this.ctx.storage.kv.delete("lease");
  const queues=await Promise.all(states.map(s=>this.env.MATCH_QUEUE.getByName(s.partition).roomAllowed(s.identity.id,s.roomId)));
  let lease={allowed:false};
  if(queues.every(Boolean)){
   if(states.length===2)lease=await authorizePair(states[0].identity,states[1].identity,this.env,{fetcher:this.fetcher});
   else if(await accountAllowed(states[0].identity,this.env,this.fetcher))lease={allowed:true,validUntil:Math.min(Date.now()+15000,states[0].expires)};
  }
  const current=this.sockets();
  if(this.ctx.storage.kv.get("closed"))return;
  // Concurrent second admission triggers its own check. Never apply a stale snapshot.
  if(current.length!==sockets.length||sockets.some(s=>!current.includes(s)))return;
  const end=Math.min(lease.validUntil??0,...states.map(s=>s.expires));
  if(!lease.allowed||end<=Date.now()){this.revoke("authorization-revoked");await this.ctx.storage.deleteAlarm();return;}
  if(states.length===2){
   this.ctx.storage.kv.put("lease",{allowed:true,validUntil:end});
   if(!this.ctx.storage.kv.get("introduced")){
    this.ctx.storage.kv.put("introduced",true);
    for(const s of sockets)this.send(s,{type:"introduction"});
   }
  }
  await this.ctx.storage.setAlarm(end);
 }
 async alarm(){await this.recheck();}
 webSocketMessage(ws,raw){
  if(this.ctx.storage.kv.get("closed"))return;
  const state=this.state(ws),now=Date.now();
  if(!state||state.expires<=now){this.revoke("expired");return;}
  if(typeof raw!=="string"||raw.length>32000){this.revoke("invalid-message");return;}
  const next=rateLimit(state,now);ws.serializeAttachment(next);
  if(next.count>60){this.revoke("rate-limited");return;}
  let m;try{m=JSON.parse(raw);}catch{return this.send(ws,{type:"error",code:"bad_json"});}
  if(!m||typeof m!=="object"||Array.isArray(m))return this.send(ws,{type:"error",code:"invalid"});
  if(m.type==="leave"||m.type==="decline"){this.revoke("peer-left");return;}
  if(!leaseValid(this.ctx.storage.kv.get("lease"),now))return this.send(ws,{type:"error",code:"authorization_required"});
  const peer=this.sockets().find(s=>s!==ws),ps=peer?this.state(peer):null;
  if(m.type==="accept"&&ps){
   const accepted={...next,accepted:true};ws.serializeAttachment(accepted);
   if(canRelay(accepted,ps,now)){this.send(ws,{type:"consented"});this.send(peer,{type:"consented"});}
   return;
  }
  if(validSignal(m)&&canRelay(next,ps,now))return this.send(peer,{type:m.type,payload:m.payload});
  this.send(ws,{type:"error",code:"not_allowed"});
 }
 async webSocketClose(){this.revoke("peer-left");await this.ctx.storage.deleteAlarm();}
 async webSocketError(){this.revoke("transport-error");await this.ctx.storage.deleteAlarm();}
}
