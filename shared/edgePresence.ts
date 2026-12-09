import type { createEdgeClient } from './edgeTransport'
type Client=ReturnType<typeof createEdgeClient>

// The pilot permits at most 20 accounts. Limit concurrent reads and never retain
// an online result after backgrounding, denial or transport failure.
export function watchEdgePresence(opts:{
 client: Pick<Client,'threadPresence'|'threadHeartbeat'>;
 connectionIds: string[]; isForeground:()=>boolean;
 onPresence:(online:Record<string,boolean>)=>void
}){
 const ids=Array.from(new Set(opts.connectionIds)).filter(id=>/^[a-zA-Z0-9_-]{1,80}$/.test(id)).slice(0,20)
 let disposed=false,timer:ReturnType<typeof setTimeout>|undefined
 const clear=()=>Object.fromEntries(ids.map(id=>[id,false]))
 async function tick(){
  if(disposed)return
  const result=clear()
  try{
   if(!opts.isForeground()||!ids.length)return
   // A heartbeat is authorized against an existing connection; try another
   // connection if the first is blocked or no longer authorized.
   for(const id of ids){
    if(disposed||!opts.isForeground())return
    try{if((await opts.client.threadHeartbeat(id)).code==='ok')break}catch{}
   }
   for(let i=0;i<ids.length;i+=4){
    if(disposed||!opts.isForeground())return
    await Promise.all(ids.slice(i,i+4).map(async id=>{
     try{const r=await opts.client.threadPresence(id);result[id]=r.code==='ok'&&r.online===true}catch{}
    }))
   }
  }finally{
   if(!disposed){
    opts.onPresence(opts.isForeground()?result:clear())
    timer=setTimeout(()=>void tick(),15000)
   }
  }
 }
 void tick()
 return {dispose(){disposed=true;clearTimeout(timer);opts.onPresence(clear())}}
}
