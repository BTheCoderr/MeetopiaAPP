// Local test entrypoint only; must never be deployed.
export {SyntheticMatchQueue} from "./match-queue.mjs";
export {GuardedRoom} from "./guarded-room.mjs";
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.hostname!=="localhost"||env.EDGE_ROOM_MODE!=="local-test")return new Response(null,{status:404});
 if(url.pathname==="/room"&&request.headers.get("Upgrade")==="websocket"){
  const room=url.searchParams.get("room");if(!room)return new Response(null,{status:400});
  return env.GUARDED_ROOM.getByName("local:"+room).fetch(new Request("https://internal.invalid/room?"+new URLSearchParams({partition:"local",room}),{headers:{Upgrade:"websocket",Authorization:request.headers.get("Authorization")??""}}));
 }
 if(request.method!=="POST")return new Response(null,{status:404});
 const b=await request.json(),q=env.MATCH_QUEUE.getByName("local");
 if(b.op==="join")return Response.json(await q.join(b.id,"music-memories"));
 if(b.op==="answer")return Response.json(await q.answer(b.id,b.invitationId,true));
 if(b.op==="leave")return Response.json(await q.leave(b.id));
 return new Response(null,{status:400});
}};
