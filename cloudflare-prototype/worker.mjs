import { DurableObject } from "cloudflare:workers";
import { ROLES, canRelay, validSignal, rateLimit } from "./policy.mjs";

const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
function respond(data,status=200){return Response.json(data,{status,headers});}
async function equals(a,b) {
  if(typeof a!=="string"||typeof b!=="string"||b.length<32||a.length>256) return false;
  const enc=new TextEncoder(), [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest("SHA-256",enc.encode(v))));
  const u=new Uint8Array(x),v=new Uint8Array(y);let diff=0;
  for(let i=0;i<u.length;i++)diff|=u[i]^v[i];
  return diff===0;
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(request.method==="GET"&&url.pathname==="/health") return respond({service:"meetopia-edge-prototype",mode:"synthetic-only",status:"ok",productionReady:false,signalingEnabled:Boolean(env.SYNTHETIC_ALPHA_SECRET&&env.SYNTHETIC_BETA_SECRET&&env.SYNTHETIC_ALPHA_SECRET!==env.SYNTHETIC_BETA_SECRET)});
    if(request.method!=="GET"||url.pathname!=="/synthetic/socket")return respond({error:"not found"},404);
    if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return respond({error:"upgrade required"},426);
    if(!env.SYNTHETIC_ALPHA_SECRET||!env.SYNTHETIC_BETA_SECRET||env.SYNTHETIC_ALPHA_SECRET===env.SYNTHETIC_BETA_SECRET)return respond({error:"prototype disabled"},503);
    const token=request.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
    const roles=await Promise.all([equals(token,env.SYNTHETIC_ALPHA_SECRET),equals(token,env.SYNTHETIC_BETA_SECRET)]);
    const role=roles[0]?"alpha":roles[1]?"beta":null;
    if(!role)return respond({error:"unauthorized"},401);
    const stub=env.SYNTHETIC_ROOM.getByName("fixed-synthetic-room");
    return stub.fetch(new Request("https://internal.invalid/socket/"+role,{headers:{Upgrade:"websocket"}}));
  }
};

export class SyntheticRoom extends DurableObject {
  // Live membership is attached to each hibernating WebSocket. On loss of a
  // connection, consent is discarded; there is no reconnect or production user state.
  openSockets(){return this.ctx.getWebSockets().filter(ws=>ws.readyState===1);}
  state(ws){return ws.deserializeAttachment();}
  send(ws,data){try{ws.send(JSON.stringify(data));}catch{try{ws.close(1011,"transport failure");}catch{}}}
  async fetch(request){
    const role=new URL(request.url).pathname.split("/").pop();
    if(!ROLES.includes(role)||request.headers.get("Upgrade")!=="websocket")return respond({error:"invalid"},400);
    const now=Date.now(), peers=this.openSockets();
    for(const ws of peers){if(this.state(ws)?.expires<=now)ws.close(1008,"expired");}
    const active=this.openSockets();
    if(active.length>=2||active.some(ws=>this.state(ws)?.role===role))return respond({error:"seat occupied"},409);
    const pair=new WebSocketPair(),client=pair[0],server=pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({role,accepted:false,expires:Math.min(now+600000,this.admissionExpiry??Infinity),window:now,count:0});
    this.send(server,{type:"waiting"});
    const both=this.openSockets();
    if(both.length===2)for(const ws of both)this.send(ws,{type:"introduction",theme:"synthetic-common-interest"});
    return new Response(null,{status:101,webSocket:client});
  }
  webSocketMessage(ws,raw){
    const now=Date.now(),state=this.state(ws);
    if(!state||state.expires<=now){ws.close(1008,"expired");return;}
    if(typeof raw!=="string"||raw.length>32000){ws.close(1009,"invalid message");return;}
    const updated=rateLimit(state,now);
    ws.serializeAttachment(updated);
    if(updated.count>60){ws.close(1008,"rate limited");return;}
    let msg;try{msg=JSON.parse(raw);}catch{this.send(ws,{type:"error",code:"bad_json"});return;}
    if(!msg||typeof msg!=="object"||Array.isArray(msg)){this.send(ws,{type:"error",code:"invalid"});return;}
    const peer=this.openSockets().find(other=>other!==ws);
    const ps=peer?this.state(peer):null;
    if(msg.type==="accept"){
      if(!peer||!ps||ps.expires<=now){this.send(ws,{type:"error",code:"no_peer"});return;}
      const next={...updated,accepted:true};ws.serializeAttachment(next);
      if(canRelay(next,ps,now)){this.send(ws,{type:"consented"});this.send(peer,{type:"consented"});}
      return;
    }
    if(msg.type==="decline"||msg.type==="leave"){this.end(ws);ws.close(1000,"left");return;}
    if(validSignal(msg)&&canRelay(updated,ps,now)){this.send(peer,{type:msg.type,payload:msg.payload});return;}
    this.send(ws,{type:"error",code:"not_allowed"});
  }
  end(ws){
    const own=this.state(ws);
    if(own)ws.serializeAttachment({...own,accepted:false,expires:0});
    for(const peer of this.openSockets()){
      if(peer===ws)continue;
      const state=this.state(peer);
      if(state){peer.serializeAttachment({...state,accepted:false,expires:0});this.send(peer,{type:"peer-left"});peer.close(1000,"peer left");}
    }
  }
  webSocketClose(ws){const s=this.state(ws);if(s&&s.expires>0)this.end(ws);}
  webSocketError(ws){const s=this.state(ws);if(s&&s.expires>0)this.end(ws);try{ws.close(1011,"error");}catch{}}
}

export { SyntheticMatchQueue } from "./match-queue.mjs";

 // Internal synthetic matched-room DO. No public Worker route invokes it.
 export class SyntheticMatchedRoom extends SyntheticRoom {
  async fetch(request){
   const u=new URL(request.url), roomId=u.searchParams.get("room"),partition=u.searchParams.get("partition"),id=u.searchParams.get("member");
   if(request.headers.get("Upgrade")!=="websocket"||!roomId||!partition||!id||!this.env.MATCH_QUEUE||!this.env.MATCHED_ROOM)return respond({error:"not available"},403);
   if(this.env.MATCHED_ROOM.idFromName(partition+":"+roomId).toString()!==this.ctx.id.toString())return respond({error:"not available"},403);
   const grant=await this.env.MATCH_QUEUE.getByName(partition).claimRoom(id,roomId);
   if(grant.code!=="admitted"||grant.expires<=Date.now())return respond({error:"not available"},403);
   // Only the internal queue assigns seats; room consent remains a second opt-in.
   this.admissionExpiry=grant.expires;
   return super.fetch(new Request("https://internal.invalid/socket/"+grant.role,{headers:{Upgrade:"websocket"}}));
  }
 }
