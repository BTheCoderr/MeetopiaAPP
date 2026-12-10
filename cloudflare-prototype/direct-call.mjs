export async function connectionPeer(identity,connectionId,env,fetcher){
 if(env.EDGE_DIRECT_CALL_ENABLED!=="true"||!identity||identity.expiresAt<=Date.now()||typeof connectionId!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(connectionId))return null;
 try{
 const r=await fetcher(env.EDGE_ACCOUNT_API_ORIGIN+"/api/internal/signaling/edge-connection",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+env.EDGE_AUTH_SECRET,"Content-Type":"application/json"},body:JSON.stringify({connectionId,userId:identity.id,version:identity.accountVersion,sessionBinding:identity.sessionBinding}),signal:AbortSignal.timeout(5000)});
 if(r.status!==200)return null;const b=await r.json();
 return b.connectionId===connectionId&&typeof b.peerId==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(b.peerId)&&b.peerId!==identity.id?b.peerId:null;
 }catch{return null;}
}
export async function directLease(a,b,connectionId,env,fetcher){
 if(!a||!b||a.id===b.id)return {allowed:false};
 const [x,y]=await Promise.all([connectionPeer(a,connectionId,env,fetcher),connectionPeer(b,connectionId,env,fetcher)]);
 const validUntil=Math.min(Date.now()+15000,a.expiresAt,b.expiresAt);
 return x===b.id&&y===a.id&&validUntil>Date.now()?{allowed:true,validUntil}:{allowed:false};
}
