// Never deploy: local synthetic identity issuer and mock account service only.
export {AccountMatchQueue} from "./account-match-queue.mjs";
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.hostname!=="localhost"||request.method!=="POST"||env.EDGE_ROOM_MODE!=="local-test")return new Response(null,{status:404});
 const token=request.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
 const b=await request.json(),q=env.ACCOUNT_QUEUE.getByName("staging-pilot");
 let out;
 switch(b.op){
 case "join":out=await q.join(token,b.theme);break;
 case "status":out=await q.status(token);break;
 case "answer":out=await q.answer(token,b.invitationId,b.accept);break;
 case "leave":out=await q.leave(token);break;
 case "claim":{const result=await q.claimRoom(token,b.roomId);out={code:result.code,role:result.role};break;}
 default:return new Response(null,{status:400});
 }
 return Response.json(out);
}};
