// Prototype policy port from server/consentIntroductions.js and themeCatalog.js.
// No production identities or authorization claims are accepted here.
export const THEMES = new Set(["music-memories","weekend-adventures","curious-minds"]);
const INTENTS=new Set(["relationship","dating","friendship","open"]);
const STYLES=new Set(["playful","thoughtful","balanced"]);
const INTERESTS=new Set(["music","fitness","food","travel","art","gaming","books","outdoors","movies","tech","sports","culture"]);
export function validatePassport(value){
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const {intent,style,interests}=value;
 if(!INTENTS.has(intent)||!STYLES.has(style)||!Array.isArray(interests)||interests.length<2||interests.length>5||new Set(interests).size!==interests.length||!interests.every(i=>INTERESTS.has(i)))return null;
 return {intent,style,interests:[...interests]};
}
export function comparePassports(a,b){
 const x=validatePassport(a),y=validatePassport(b);
 if(!x||!y||(x.intent!==y.intent&&x.intent!=="open"&&y.intent!=="open"))return null;
 const sharedInterests=x.interests.filter(i=>y.interests.includes(i));
 return sharedInterests.length?{sharedInterests,score:sharedInterests.length*10+(x.style===y.style?3:0)+(x.intent===y.intent?2:0)}:null;
}
export function emptyQueue(){return {waiting:[],invitations:[]};}
const validId=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(id);
export function prune(queue,now){
 return {waiting:queue.waiting.filter(x=>x.expiresAt>now),invitations:queue.invitations.filter(x=>x.expiresAt>now)};
}
function active(queue,id){return queue.waiting.some(x=>x.id===id)||queue.invitations.some(x=>x.members.includes(id));}
// A caller must supply trusted identity, eligibility and block checks. The
// local harness uses synthetic fixture identities only. No client supplied authorization.
export function search(queue,member,themeId,{now,inviteId,canIntroduce}){
 queue=prune(queue,now);
 const passport=validatePassport(member?.passport);
 if(!THEMES.has(themeId)||!validId(member?.id)||member?.eligible!==true||!passport)return {queue,result:{code:"invalid_member_or_theme"}};
 if(active(queue,member.id))return {queue,result:{code:"already_searching"}};
 let best=null;
 for(const candidate of queue.waiting){
  if(candidate.themeId!==themeId||candidate.id===member.id||!canIntroduce(member.id,candidate.id))continue;
  const comparison=comparePassports(passport,candidate.passport);
  if(comparison&&(!best||comparison.score>best.comparison.score))best={candidate,comparison};
 }
 if(!best){
  if(queue.waiting.length>=100)return {queue,result:{code:"queue_full"}};
  return {queue:{...queue,waiting:[...queue.waiting,{id:member.id,passport,themeId,expiresAt:now+90000}]},result:{code:"searching"}};
 }
 if(!validId(inviteId)||queue.invitations.some(x=>x.id===inviteId))return {queue,result:{code:"invalid_invitation"}};
 if(queue.invitations.length>=50)return {queue,result:{code:"queue_full"}};
 const invitation={id:inviteId,members:[member.id,best.candidate.id],accepted:[],themeId,sharedInterests:best.comparison.sharedInterests,expiresAt:now+30000};
 return {queue:{waiting:queue.waiting.filter(x=>x.id!==best.candidate.id),invitations:[...queue.invitations,invitation]},result:{code:"offered",invitation}};
}
export function respond(queue,memberId,invitationId,accept,{now,canIntroduce}){
 queue=prune(queue,now);
 const inv=queue.invitations.find(x=>x.id===invitationId&&x.members.includes(memberId));
 if(!inv)return {queue,result:{code:"not_available"}};
 const remove=()=>({...queue,invitations:queue.invitations.filter(x=>x.id!==inv.id)});
 if(!canIntroduce(...inv.members))return {queue:remove(),result:{code:"cancelled"}};
 if(accept!==true)return {queue:remove(),result:{code:"declined"}};
 const accepted=[...new Set([...inv.accepted,memberId])];
 if(accepted.length===2)return {queue:remove(),result:{code:"approved",invitation:{...inv,accepted}}};
 return {queue:{...queue,invitations:queue.invitations.map(x=>x.id===inv.id?{...inv,accepted}:x)},result:{code:"recorded"}};
}
export function cancel(queue,memberId,now){
 queue=prune(queue,now);
 return {...queue,waiting:queue.waiting.filter(x=>x.id!==memberId),invitations:queue.invitations.filter(x=>!x.members.includes(memberId))};
}
