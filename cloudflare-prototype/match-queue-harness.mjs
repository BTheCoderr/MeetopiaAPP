// Never deploy this file. Local test entrypoint only.
export { SyntheticMatchQueue } from "./match-queue.mjs";
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(request.method!=="POST"||url.hostname!=="localhost")return new Response(null,{status:404});
 const body=await request.json();
 const stub=env.MATCH_QUEUE.getByName(body.partition??"local");
 let result;
 switch(body.op){
 case "join":result=await stub.join(body.id,body.theme);break;
 case "answer":result=await stub.answer(body.id,body.invitationId,body.accept);break;
 case "leave":result=await stub.leave(body.id);break;
 case "status":result=await stub.status(body.id);break;
 case "counts":result=await stub.counts();break;
 default:return new Response(null,{status:400});
 }
 return Response.json(result);
}};
