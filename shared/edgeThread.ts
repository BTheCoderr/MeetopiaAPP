import type { createEdgeClient } from './edgeTransport'
type Client=ReturnType<typeof createEdgeClient>
export type ThreadMessage={id:string;content:string;createdAt:string;readAt?:string|null;senderId:string;receiverId:string;mine:boolean}
export function watchEdgeThread(opts:{client:Client;connectionId:string;otherUserId:string;isForeground:()=>boolean;onMessage:(m:ThreadMessage)=>void;onRead:(ids:string[],at:string)=>void;onPresence:(v:boolean)=>void;onTyping:(v:boolean)=>void;onConnected:(v:boolean)=>void;onUnavailable:()=>void}){
 let stopped=false,busy=false,loop:ReturnType<typeof setTimeout>|undefined,lastBeat=0,lastTyping=0
 const seen=new Map<string,string|null>()
 const clear=()=>{opts.onConnected(false);opts.onPresence(false);opts.onTyping(false)}
 async function tick(){
  if(stopped||busy)return
  busy=true
  try{
   if(!opts.isForeground()){clear();return}
   if(Date.now()-lastBeat>=15000){const beat=await opts.client.threadHeartbeat(opts.connectionId);if(beat.code!=='ok')throw Error('unavailable');lastBeat=Date.now()}
   if(stopped||!opts.isForeground())return
   const [snapshot,activity]=await Promise.all([opts.client.threadSnapshot(opts.connectionId),opts.client.threadActivity(opts.connectionId)])
   if(stopped||!opts.isForeground())return
   if(snapshot.code!=='ok'||snapshot.peerId!==opts.otherUserId||activity.code!=='ok'||!Array.isArray(snapshot.messages)){clear();opts.onUnavailable();return}
   for(const raw of snapshot.messages.slice(-100)){
    if(!raw||typeof raw.id!=='string'||typeof raw.content!=='string'||typeof raw.createdAt!=='string'||typeof raw.senderId!=='string'||typeof raw.receiverId!=='string'||(raw.senderId!==opts.otherUserId&&raw.receiverId!==opts.otherUserId))continue
    const m:ThreadMessage={...raw,mine:raw.senderId!==opts.otherUserId}
    if(!seen.has(m.id))opts.onMessage(m)
    if(m.readAt&&seen.get(m.id)!==m.readAt)opts.onRead([m.id],m.readAt)
    seen.set(m.id,m.readAt??null)
   }
   while(seen.size>200){const first=seen.keys().next().value;if(first===undefined)break;seen.delete(first)}
   opts.onPresence(activity.online===true);opts.onTyping(activity.typing===true);opts.onConnected(true)
  }catch{if(!stopped)clear()}
  finally{busy=false;if(!stopped)loop=setTimeout(()=>tick(),2500)}
 }
 void tick()
 return {typing(value:boolean){if(stopped||!opts.isForeground()||value&&Date.now()-lastTyping<1000)return;lastTyping=Date.now();void opts.client.threadActivity(opts.connectionId,value).catch(()=>{})},dispose(){stopped=true;clearTimeout(loop);if(opts.isForeground())void opts.client.threadActivity(opts.connectionId,false).catch(()=>{});clear()}}
}
