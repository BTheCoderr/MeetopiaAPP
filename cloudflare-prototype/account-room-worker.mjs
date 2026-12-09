// Disabled by default; explicit isolated staging configuration is required.
import { threadRpc } from "./connection-thread.mjs";
import { allowedRequest, PILOT_ORIGIN, stagingMode } from "./pilot-config.mjs";
export {AccountMatchQueue} from "./account-match-queue.mjs";
export {AccountGuardedRoom} from "./guarded-room.mjs";
const PROTOCOL="meetopia-edge-v1";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export default {async fetch(req,env){
 const url=new URL(req.url),origin=req.headers.get("Origin");
 if(!allowedRequest(url,env))return new Response(null,{status:404});
 if(origin&&origin!==env.EDGE_ALLOWED_STAGING_ORIGIN&&!(stagingMode(env)&&origin===PILOT_ORIGIN))return new Response(null,{status:403});
 const headers={"Cache-Control":"no-store","Vary":"Origin",...(origin?{"Access-Control-Allow-Origin":origin}:{})};
 const json=(body,status=200)=>Response.json(body,{status,headers});
 if(req.method==="OPTIONS"&&url.pathname==="/v1/match")return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type"}});
 if(req.method==="POST"&&url.pathname==="/v1/match"){
  if(Number(req.headers.get("Content-Length")??0)>8192)return json({code:"invalid"},413);
  const token=req.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if(!token||token.length>65536)return json({code:"not_available"},401);
  let b;try{const raw=await req.text();if(raw.length>8192)return json({code:"invalid"},413);b=JSON.parse(raw);}catch{return json({code:"invalid"},400);}
  if(!b||typeof b!=="object"||Array.isArray(b))return json({code:"invalid"},400);
  const q=env.ACCOUNT_QUEUE.getByName("staging-pilot");
  let result;
  switch(b.op){
   case "thread-activity":result=await q.threadActivity(token,b.connectionId,b.typing);break;
   case "thread":result=await threadRpc(token,b,env);break;
   case "direct-invite":result=await q.directInvite(token,b.connectionId);break;
   case "direct-status":result=await q.directStatus(token);break;
   case "direct-answer":result=await q.directAnswer(token,b.callId,b.accept);break;
   case "direct-cancel":result=await q.directCancel(token,b.callId);break;
   case "join":result=await q.join(token,b.theme);break;
   case "status":result=await q.status(token);break;
   case "answer":result=await q.answer(token,b.invitationId,b.accept);break;
   case "leave":result=await q.leave(token);break;
   case "ticket":result=await q.issueTicket(token,b.roomId);break;
   default:return json({code:"invalid"},400);
  }
  return json(result,result.code==="not_available"?403:result.code==="retry"?409:200);
 }
 const match=url.pathname.match(/^\/v1\/room\/([^/]+)$/);
 if(req.method==="GET"&&match&&UUID.test(match[1])&&!url.search&&req.headers.get("Upgrade")==="websocket"){
  const protocols=req.headers.get("Sec-WebSocket-Protocol")??"";
  if(!/^meetopia-edge-v1,\s*ticket\.[0-9a-f]{64}$/.test(protocols))return json({code:"not_available"},403);
  const room=env.GUARDED_ROOM.getByName("staging-pilot:"+match[1]);
  return room.fetch(new Request("https://internal.invalid/room?"+new URLSearchParams({partition:"staging-pilot",room:match[1]}),{headers:{Upgrade:"websocket","Sec-WebSocket-Protocol":protocols}}));
 }
 return json({code:"not_found"},404);
}};
