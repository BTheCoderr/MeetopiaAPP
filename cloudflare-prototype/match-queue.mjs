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
  const {queue,result}=fn(prune(this.#read(),now),now);
  const deadlines=[...queue.waiting,...queue.invitations].map(x=>x.expiresAt);
  if(deadlines.length) {
   storage.kv.put("queue",queue);
   await storage.setAlarm(Math.min(...deadlines));
  } else {
   storage.kv.delete("queue");
   await storage.deleteAlarm();
  }
  return result;
 }
 async join(id,theme){
  return this.#change((q,now)=>search(q,member(id),theme,{now,inviteId:crypto.randomUUID(),canIntroduce}));
 }
 async answer(id,invitationId,accept){
  if(!member(id)?.eligible)return {code:"not_available"};
  return this.#change((q,now)=>respond(q,id,invitationId,accept,{now,canIntroduce}));
 }
 async leave(id){
  if(!member(id)?.eligible)return {code:"not_available"};
  return this.#change((q,now)=>({queue:cancel(q,id,now),result:{code:"cancelled"}}));
 }
 // Return only this synthetic caller's status; never list other users.
 async status(id){
  if(!member(id)?.eligible)return {code:"not_available"};
  const q=prune(this.#read(),Date.now());
  const invitation=q.invitations.find(x=>x.members.includes(id));
  return invitation?{code:"offered",invitation}:q.waiting.some(x=>x.id===id)?{code:"searching"}:{code:"idle"};
 }
 // Test-only diagnostic: no user details, no mutating clock override.
 async counts(){
  const q=this.#read();
  return {waiting:q.waiting.length,invitations:q.invitations.length,nextAlarm:await this.ctx.storage.getAlarm()};
 }
 async alarm(){
  await this.#change(q=>({queue:q,result:null}));
 }
}
