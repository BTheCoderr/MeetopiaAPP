import { DurableObject } from "cloudflare:workers";
import { emptyQueue, search, respond, cancel, prune } from "./matchmaking.mjs";

// Internal RPC only. No public routing or production credentials.
// Fixed synthetic fixtures make authorization assumptions explicit.
const fixtures=Object.freeze({
 alpha:{id:"alpha",eligible:true,passport:{intent:"dating",style:"balanced",interests:["music","books"]}},
 beta:{id:"beta",eligible:true,passport:{intent:"dating",style:"balanced",interests:["music","books"]}},
 gamma:{id:"gamma",eligible:true,passport:{intent:"dating",style:"playful",interests:["music","art"]}},
 blocked:{id:"blocked",eligible:true,passport:{intent:"dating",style:"balanced",interests:["music","books"]}},
 restricted:{id:"restricted",eligible:false,passport:{intent:"dating",style:"balanced",interests:["music","books"]}}
});
const member=id=>Object.hasOwn(fixtures,id)?fixtures[id]:null;
const canIntroduce=(a,b)=>Boolean(a!==b&&member(a)?.eligible&&member(b)?.eligible&&a!=="blocked"&&b!=="blocked");
export class SyntheticMatchQueue extends DurableObject {
 // SQLite-backed synchronous KV; reads, mutation and alarm scheduling are
 // submitted without external I/O or an intervening await.
 #read(){return this.ctx.storage.kv.get("queue")??emptyQueue();}
 async #change(fn,now=Date.now()){
  const storage=this.ctx.storage;
  const old=this.#read();
  const grants=(old.grants??[]).filter(g=>g.expiresAt>now);
  const {queue,result,grants:nextGrants=grants}=fn(prune(old,now),now,grants);
  const deadlines=[...queue.waiting,...queue.invitations,...nextGrants].map(x=>x.expiresAt);
  if(deadlines.length) {
   storage.kv.put("queue",{...queue,grants:nextGrants});
   await storage.setAlarm(Math.min(...deadlines));
  } else {
   storage.kv.delete("queue");
   await storage.deleteAlarm();
  }
  return result;
 }
 async join(id,theme){
  return this.#change((q,now,grants)=>grants.some(g=>g.members.includes(id))?{queue:q,result:{code:"room_active"}}:search(q,member(id),theme,{now,inviteId:crypto.randomUUID(),canIntroduce}));
 }
 async answer(id,invitationId,accept){
  if(!member(id)?.eligible)return {code:"not_available"};
  return this.#change((q,now,grants)=>{
   const next=respond(q,id,invitationId,accept,{now,canIntroduce});
   if(next.result.code!=="approved")return next;
   const inv=next.result.invitation;
   const grant={id:inv.id,members:inv.members,themeId:inv.themeId,admissionExpiresAt:now+30000,expiresAt:now+600000,claimed:[]};
   return {...next,grants:[...grants,grant],result:{code:"approved",invitation:inv,roomId:grant.id}};
  });
 }
 async leave(id){
  if(!member(id)?.eligible)return {code:"not_available"};
  return this.#change((q,now,grants)=>({queue:cancel(q,id,now),grants:grants.filter(g=>!g.members.includes(id)),result:{code:"cancelled"}}));
 }
 // Return only this synthetic caller's status; never list other users.
 async status(id){
  if(!member(id)?.eligible)return {code:"not_available"};
  const now=Date.now(),old=this.#read(),q=prune(old,now);
  const room=(old.grants??[]).find(g=>g.expiresAt>now&&g.members.includes(id));
  if(room)return {code:"room_active",roomId:room.id,admissionExpiresAt:room.admissionExpiresAt};
  const invitation=q.invitations.find(x=>x.members.includes(id));
  return invitation?{code:"offered",invitation}:q.waiting.some(x=>x.id===id)?{code:"searching"}:{code:"idle"};
 }
 // Internal only; the caller must have already authenticated the fixture identity.
 // A claimed seat cannot be reused, even if room creation fails.
 async claimRoom(id,roomId){
  return this.#change((q,now,grants)=>{
   const g=grants.find(x=>x.id===roomId&&x.members.includes(id));
   if(!g||g.admissionExpiresAt<=now||g.claimed.includes(id)||!canIntroduce(...g.members))return {queue:q,result:{code:"not_available"}};
   return {queue:q,grants:grants.map(x=>x.id===g.id?{...x,claimed:[...x.claimed,id]}:x),result:{code:"admitted",role:g.members[0]===id?"alpha":"beta",expires:g.expiresAt}};
  });
 }
 // Internal lease check; cancellation invalidates all subsequent renewals.
 async roomAllowed(id,roomId){
  const g=(this.#read().grants??[]).find(x=>x.id===roomId&&x.members.includes(id));
  return Boolean(g&&g.expiresAt>Date.now()&&g.claimed.includes(id)&&canIntroduce(...g.members));
 }
 // Test-only diagnostic: no user details, no mutating clock override.
 async counts(){
  const q=this.#read();
  return {waiting:q.waiting.length,invitations:q.invitations.length,grants:(q.grants??[]).length,nextAlarm:await this.ctx.storage.getAlarm()};
 }
 async alarm(){
  await this.#change(q=>({queue:q,result:null}));
 }
}
