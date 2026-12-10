import {verifyEdgeToken} from "./account-auth.mjs";
import {accountFetch,accountMode,edgeAudience} from "./pilot-config.mjs";
export async function threadRpc(token,b,env,fetcher=(url,init)=>accountFetch(env,url,init)){
 const denied={code:"not_available"};
 if(!accountMode(env)||env.EDGE_THREAD_ENABLED!=="true"||env.EDGE_DIRECT_CALL_ENABLED!=="true"||typeof b.connectionId!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(b.connectionId)||!["snapshot","message","read","presence","heartbeat"].includes(b.action))return denied;
 try{
 const i=await verifyEdgeToken(token,env.EDGE_AUTH_SECRET,Date.now(),edgeAudience(env));if(!i)return denied;
 const r=await fetcher(env.EDGE_ACCOUNT_API_ORIGIN+"/api/internal/signaling/edge-connection",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+env.EDGE_AUTH_SECRET,"Content-Type":"application/json"},body:JSON.stringify({connectionId:b.connectionId,userId:i.id,version:i.accountVersion,sessionBinding:i.sessionBinding,op:b.action,messageId:b.messageId,messageIds:b.messageIds}),signal:AbortSignal.timeout(5000)});
 if(r.status!==200)return denied;const data=await r.json();if(data.connectionId!==b.connectionId||typeof data.peerId!=="string"||data.peerId===i.id)return denied;
 return {...data,code:"ok"};
 }catch{return denied;}
}
