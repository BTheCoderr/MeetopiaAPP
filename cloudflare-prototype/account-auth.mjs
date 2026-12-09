import {productionMode,edgeAudience,PRODUCTION_WEB} from "./pilot-config.mjs";
import { validatePassport, comparePassports } from "./matchmaking.mjs";

// Port of Meetopia's existing body.signature HMAC format, not a new login.
// A dedicated staging secret and origin must be configured; no production fallback.
const MAX_TOKEN=65536, MAX_LIFETIME=300000, CLOCK_SKEW=15000;
const validId=s=>typeof s==="string"&&s.length>0&&s.length<=128&&!/[\s\u0000-\u001f]/.test(s);
function decode64(s){
 if(typeof s!=="string"||!s||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)throw Error("invalid encoding");
 const raw=atob(s.replace(/-/g,"+").replace(/_/g,"/"));
 const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
 const canonical=btoa(raw).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
 if(canonical!==s)throw Error("noncanonical encoding");
 return bytes;
}
export async function verifyMeetopiaToken(token,secret,now=Date.now(),edge=false,audience="meetopia-edge-staging"){
 if(typeof secret!=="string"||secret.length<32||typeof token!=="string"||token.length>MAX_TOKEN)return null;
 try{
  const parts=token.split(".");if(parts.length!==2)return null;
  const [body,sig]=parts,signature=decode64(sig);if(signature.length!==32)return null;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  if(!await crypto.subtle.verify("HMAC",key,signature,new TextEncoder().encode(body)))return null;
  const p=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(decode64(body)));
  if(!p||typeof p!=="object"||Array.isArray(p)||Object.hasOwn(p,"type")||!validId(p.sub)||
    !Number.isSafeInteger(p.accountVersion)||p.accountVersion<0||!Number.isSafeInteger(p.exp)||p.exp<=now||p.exp>now+MAX_LIFETIME+CLOCK_SKEW||
    p.adultConfirmed!==true||!Array.isArray(p.blocked)||p.blocked.length>1000||!p.blocked.every(validId))return null;
  const passport=validatePassport(p.passport);if(!passport)return null;
  if(edge?(p.aud!==audience||typeof p.sessionBinding!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(p.sessionBinding)):(Object.hasOwn(p,"aud")||Object.hasOwn(p,"sessionBinding")))return null;
  return {id:p.sub,accountVersion:p.accountVersion,expiresAt:p.exp,adultConfirmed:true,blocked:[...new Set(p.blocked)],passport,...(edge?{sessionBinding:p.sessionBinding}:{})};
 }catch{return null;}
}
function stageOrigin(env){
 if(env?.EDGE_AUTH_MODE!=="staging"||typeof env.SOCKET_AUTH_SECRET!=="string"||env.SOCKET_AUTH_SECRET.length<32)return null;
 try{
  const u=new URL(env.EDGE_ACCOUNT_API_ORIGIN);
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.pathname!=="/"||u.search||u.hash||u.origin==="https://meetopia-live.netlify.app")return null;
  if(u.origin!==env.EDGE_ACCOUNT_API_ORIGIN||u.origin!==env.EDGE_ALLOWED_STAGING_ORIGIN)return null;
  return u.origin;
 }catch{return null;}
}
export async function accountAllowed(identity,env,fetcher=fetch){
 const origin=stageOrigin(env);
 if(!origin||!identity||!validId(identity.id)||!Number.isSafeInteger(identity.accountVersion)||identity.accountVersion<0)return false;
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),5000);
 try{
  const response=await fetcher(origin+"/api/internal/signaling/account",{
   method:"POST",headers:{Authorization:"Bearer "+env.SOCKET_AUTH_SECRET,"Content-Type":"application/json"},
   body:JSON.stringify({userId:identity.id,version:identity.accountVersion}),redirect:"manual",signal:controller.signal});
  // Older workerd does not support redirect:"error". Manual mode never follows
  // a redirect, and the explicit status check rejects every redirect response.
  return response.status===200&&(await response.json()).active===true;
 }catch{return false;}finally{clearTimeout(timer);}
}
export function compatibleAccounts(a,b,now=Date.now()){
 return Boolean(a&&b&&a.id!==b.id&&a.adultConfirmed===true&&b.adultConfirmed===true&&a.expiresAt>now&&b.expiresAt>now&&
   Array.isArray(a.blocked)&&Array.isArray(b.blocked)&&!a.blocked.includes(b.id)&&!b.blocked.includes(a.id)&&comparePassports(a.passport,b.passport));
}
// Check current server moderation status independently of signed claims.
// Re-use at admission and on the room's future revalidation alarm.
// Returned lease is intentionally short, and never outlives a signed token.
export async function authorizePair(a,b,env,{fetcher=fetch,now=Date.now}={}){
 if(!compatibleAccounts(a,b,now()))return {allowed:false};
 const checks=await Promise.all([accountAllowed(a,env,fetcher),accountAllowed(b,env,fetcher)]);
 const checkedAt=now();
 if(!checks.every(Boolean)||!compatibleAccounts(a,b,checkedAt))return {allowed:false};
 return {allowed:true,validUntil:Math.min(checkedAt+15000,a.expiresAt,b.expiresAt)};
}
export function leaseValid(lease,now=Date.now()){
 return lease?.allowed===true&&Number.isSafeInteger(lease.validUntil)&&lease.validUntil>now;
}
// Refresh only from a new server-signed token for the exact same identity and
// moderation version. Version changes require a new session/room admission.
export async function refreshIdentity(previous,token,env,now=Date.now()){
 if(!stageOrigin(env))return null;
 const next=await verifyMeetopiaToken(token,env.SOCKET_AUTH_SECRET,now);
 return next&&previous&&next.id===previous.id&&next.accountVersion===previous.accountVersion?next:null;
}

export const verifyEdgeToken=(token,secret,now=Date.now(),audience="meetopia-edge-staging")=>verifyMeetopiaToken(token,secret,now,true,audience);
function edgeOrigin(env){
 if(typeof env?.EDGE_AUTH_SECRET!=="string"||env.EDGE_AUTH_SECRET.length<32||env.EDGE_AUTH_SECRET===env.SOCKET_AUTH_SECRET)return null;
 if(productionMode(env))return PRODUCTION_WEB;
 return stageOrigin({...env,SOCKET_AUTH_SECRET:env.EDGE_AUTH_SECRET});
}
export async function edgeAccountState(identity,peerId,env,fetcher=fetch,now=Date.now){
 const origin=edgeOrigin(env);
 if(!origin||!identity||!validId(identity.id)||identity.expiresAt<=now()||!Number.isSafeInteger(identity.accountVersion)||identity.accountVersion<0||
    typeof identity.sessionBinding!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(identity.sessionBinding)||
    (peerId!==undefined&&(!validId(peerId)||peerId===identity.id)))return null;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
 try{
  const res=await fetcher(origin+"/api/internal/signaling/edge-account",{method:"POST",headers:{Authorization:"Bearer "+env.EDGE_AUTH_SECRET,"Content-Type":"application/json"},body:JSON.stringify({userId:identity.id,version:identity.accountVersion,sessionBinding:identity.sessionBinding,peerId}),redirect:"manual",signal:controller.signal});
  if(res.status!==200)return null;
  const p=await res.json(),passport=validatePassport(p.passport);
  if(p.active!==true||!passport||!Number.isSafeInteger(p.sessionExpiresAt)||p.sessionExpiresAt<=now()||identity.expiresAt<=now())return null;
  return {passport,sessionExpiresAt:p.sessionExpiresAt};
 }catch{return null;}finally{clearTimeout(timer);}
}
export async function authorizeEdgePair(a,b,env,{fetcher=fetch,now=Date.now}={}){
 if(!a||!b||a.id===b.id||a.adultConfirmed!==true||b.adultConfirmed!==true||a.expiresAt<=now()||b.expiresAt<=now())return {allowed:false};
 const [x,y]=await Promise.all([edgeAccountState(a,b.id,env,fetcher,now),edgeAccountState(b,a.id,env,fetcher,now)]);
 const checked=now();
 if(!x||!y||!comparePassports(x.passport,y.passport)||a.expiresAt<=checked||b.expiresAt<=checked)return {allowed:false};
 return {allowed:true,validUntil:Math.min(checked+15000,a.expiresAt,b.expiresAt,x.sessionExpiresAt,y.sessionExpiresAt)};
}
export async function refreshEdgeIdentity(previous,token,env,now=Date.now()){
 if(!edgeOrigin(env))return null;
 const next=await verifyEdgeToken(token,env.EDGE_AUTH_SECRET,now,edgeAudience(env));
 return next&&previous&&next.id===previous.id&&next.accountVersion===previous.accountVersion&&next.sessionBinding===previous.sessionBinding&&next.expiresAt>previous.expiresAt?next:null;
}
