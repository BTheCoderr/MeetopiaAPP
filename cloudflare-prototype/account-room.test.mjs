import test from "node:test";
import assert from "node:assert/strict";
import {createHmac,randomBytes} from "node:crypto";
import {fileURLToPath} from "node:url";
import {Miniflare,Response} from "miniflare";
test("browser-style ticket admission through account matchmaking and private WebSockets",{timeout:60000},async t=>{
 const secret=randomBytes(32).toString("hex"),sessions=Object.fromEntries(["alpha","beta","outsider"].map(id=>[id,randomBytes(32).toString("base64url")]));
 const passport={intent:"dating",style:"balanced",interests:["music","books"]},origin="https://staging.example.test";
 let blocked=false;
 const mf=new Miniflare({modules:true,scriptPath:fileURLToPath(new URL("./account-room-worker.mjs",import.meta.url)),compatibilityDate:"2026-07-30",cf:false,bindings:{EDGE_ROOM_MODE:"local-test",EDGE_VIBE_ENABLED:"true",EDGE_AUTH_MODE:"staging",EDGE_AUTH_SECRET:secret,EDGE_ACCOUNT_API_ORIGIN:origin,EDGE_ALLOWED_STAGING_ORIGIN:origin},durableObjects:{ACCOUNT_QUEUE:{className:"AccountMatchQueue",useSQLite:true},GUARDED_ROOM:{className:"AccountGuardedRoom",useSQLite:true}},serviceBindings:{EDGE_TEST_ACCOUNT_API:async req=>{
 const p=await req.json();return Response.json({active:req.headers.get("Authorization")==="Bearer "+secret&&sessions[p.userId]===p.sessionBinding&&p.version===3&&!(blocked&&p.peerId),passport,sessionExpiresAt:Date.now()+600000});
 }}});
 const sockets=[];t.after(async()=>{for(const s of sockets){try{s.close()}catch{}}await mf.dispose()});
 const token=id=>{const b=Buffer.from(JSON.stringify({aud:"meetopia-edge-staging",sub:id,accountVersion:3,sessionBinding:sessions[id],exp:Date.now()+240000,adultConfirmed:true,blocked:[],passport})).toString("base64url");return b+"."+createHmac("sha256",secret).update(b).digest("base64url");};
 const a=token("alpha"),b=token("beta"),c=token("outsider");
 async function rpc(tok,op,data={}){const res=await mf.dispatchFetch("http://localhost/v1/match",{method:"POST",headers:{Origin:origin,Authorization:"Bearer "+tok,"Content-Type":"application/json"},body:JSON.stringify({op,...data})});return res.json();}
 const ws=(id,ticket,orig=origin)=>mf.dispatchFetch("http://localhost/v1/room/"+id,{headers:{Upgrade:"websocket",Origin:orig,"Sec-WebSocket-Protocol":"meetopia-edge-v1, ticket."+ticket}});
 assert.equal((await mf.dispatchFetch("http://localhost/v1/match",{method:"OPTIONS",headers:{Origin:"https://untrusted.example"}})).status,403);
 assert.equal((await rpc(a,"join",{theme:"music-memories"})).code,"searching");
 const inv=(await rpc(b,"join",{theme:"music-memories"})).invitation.id;
 assert.equal((await rpc(a,"ticket",{roomId:inv})).code,"not_available");
 await rpc(a,"answer",{invitationId:inv,accept:true});assert.equal((await rpc(b,"answer",{invitationId:inv,accept:true})).code,"approved");
 assert.equal((await rpc(c,"ticket",{roomId:inv})).code,"not_available");
 const old=(await rpc(a,"ticket",{roomId:inv})).ticket,ta=(await rpc(a,"ticket",{roomId:inv})).ticket,tb=(await rpc(b,"ticket",{roomId:inv})).ticket;
 assert.notEqual(old,ta);assert.equal((await ws(inv,old)).status,403);
 assert.equal((await ws(inv,ta,"https://untrusted.example")).status,403);
 assert.equal((await ws(inv,"0".repeat(64))).status,403);
 function client(res){assert.equal(res.status,101);assert.equal(res.headers.get("Sec-WebSocket-Protocol"),"meetopia-edge-v1");const socket=res.webSocket;sockets.push(socket);const messages=[];let closed=null;socket.addEventListener("message",e=>messages.push(JSON.parse(e.data)));socket.addEventListener("close",e=>{closed=e.code});socket.accept();return {socket,messages,get closed(){return closed},send:m=>socket.send(JSON.stringify(m))};}
 const A=client(await ws(inv,ta));assert.equal((await ws(inv,ta)).status,403);
 const B=client(await ws(inv,tb));assert.equal((await ws(inv,tb)).status,403);
 async function until(fn,ms=5000){const end=Date.now()+ms;while(Date.now()<end){if(fn())return;await new Promise(r=>setTimeout(r,25));}assert.fail("timeout");}
 await until(()=>A.messages.some(m=>m.type==="introduction")&&B.messages.some(m=>m.type==="introduction"));
 assert.equal(A.messages.find(m=>m.type==="introduction").peerUserId,"beta");
 assert.equal(B.messages.find(m=>m.type==="introduction").peerUserId,"alpha");
 A.send({type:"room-chat",content:"before consent"});
 await until(()=>A.messages.some(m=>m.code==="not_allowed"));
 assert.ok(!B.messages.some(m=>m.type==="room-chat"));
 const offer={type:"offer",payload:{type:"offer",sdp:"synthetic"}};
 A.send(offer);await until(()=>A.messages.some(m=>m.code==="not_allowed"));
 A.send({type:"accept"});B.send({type:"accept"});await until(()=>A.messages.some(m=>m.type==="consented"));
 A.send(offer);await until(()=>B.messages.some(m=>m.type==="offer"));
 A.send({type:"room-chat",content:" hello ",mine:false,id:"spoof",senderId:"outsider"});
 await until(()=>A.messages.some(m=>m.type==="room-chat")&&B.messages.some(m=>m.type==="room-chat"));
 const sent=A.messages.find(m=>m.type==="room-chat"),received=B.messages.find(m=>m.type==="room-chat");
 assert.equal(sent.mine,true);assert.equal(received.mine,false);assert.equal(received.content,"hello");assert.equal(sent.id,received.id);assert.notEqual(sent.id,"spoof");assert.equal(received.senderId,undefined);
 A.send({type:"room-chat",content:"x".repeat(1001)});
 await until(()=>A.messages.filter(m=>m.code==="not_allowed").length>=3);
 assert.equal(B.messages.filter(m=>m.type==="room-chat").length,1);
 await until(()=>A.messages.some(m=>m.type==="vibe-room-state")&&B.messages.some(m=>m.type==="vibe-room-state"));
 A.send({type:"vibe-room-next",sessionId:inv});B.send({type:"vibe-room-next",sessionId:inv});await until(()=>A.messages.some(m=>m.type==="vibe-room-state"&&m.payload.index===1));
 A.send({type:"vibe-room-answer",sessionId:inv,choice:"explore"});await until(()=>A.messages.some(m=>m.type==="vibe-room-state"&&m.payload.myChoice==="explore"));assert.ok(!B.messages.some(m=>m.type==="vibe-room-state"&&m.payload.reveal));
 B.send({type:"vibe-room-answer",sessionId:inv,choice:"cozy"});await until(()=>B.messages.some(m=>m.type==="vibe-room-state"&&m.payload.revealed));
 blocked=true;await until(()=>A.closed===1008&&B.closed===1008,25000);
 t.diagnostic("PASS browser subprotocol ticket rotation and replay rejection, authenticated consent, signaling, live block revocation");
});

test("direct Connection calls require recipient consent and current membership",{timeout:60000},async t=>{
 const secret=randomBytes(32).toString("hex"),sessions=Object.fromEntries(["alpha","beta","outsider"].map(id=>[id,randomBytes(32).toString("base64url")]));
 const passport={intent:"dating",style:"balanced",interests:["music","books"]},origin="https://staging.example.test";
 let blocked=false;
 const mf=new Miniflare({modules:true,scriptPath:fileURLToPath(new URL("./account-room-worker.mjs",import.meta.url)),compatibilityDate:"2026-07-30",cf:false,bindings:{EDGE_ROOM_MODE:"local-test",EDGE_DIRECT_CALL_ENABLED:"true",EDGE_VIBE_ENABLED:"true",EDGE_AUTH_MODE:"staging",EDGE_AUTH_SECRET:secret,EDGE_ACCOUNT_API_ORIGIN:origin,EDGE_ALLOWED_STAGING_ORIGIN:origin},durableObjects:{ACCOUNT_QUEUE:{className:"AccountMatchQueue",useSQLite:true},GUARDED_ROOM:{className:"AccountGuardedRoom",useSQLite:true}},serviceBindings:{EDGE_TEST_ACCOUNT_API:async req=>{
 const p=await req.json();if(new URL(req.url).pathname.endsWith("/edge-connection"))return p.connectionId==="conn"&&["alpha","beta"].includes(p.userId)&&!blocked?Response.json({connectionId:"conn",peerId:p.userId==="alpha"?"beta":"alpha"}):new Response(null,{status:403});return Response.json({active:req.headers.get("Authorization")==="Bearer "+secret&&sessions[p.userId]===p.sessionBinding&&p.version===3&&!(blocked&&p.peerId),passport,sessionExpiresAt:Date.now()+600000});
 }}});
 const sockets=[];t.after(async()=>{for(const s of sockets){try{s.close()}catch{}}await mf.dispose()});
 const token=id=>{const b=Buffer.from(JSON.stringify({aud:"meetopia-edge-staging",sub:id,accountVersion:3,sessionBinding:sessions[id],exp:Date.now()+240000,adultConfirmed:true,blocked:[],passport})).toString("base64url");return b+"."+createHmac("sha256",secret).update(b).digest("base64url");};
 const a=token("alpha"),b=token("beta"),c=token("outsider");
 async function rpc(tok,op,data={}){const res=await mf.dispatchFetch("http://localhost/v1/match",{method:"POST",headers:{Origin:origin,Authorization:"Bearer "+tok,"Content-Type":"application/json"},body:JSON.stringify({op,...data})});return res.json();}
 const ws=(id,ticket,orig=origin)=>mf.dispatchFetch("http://localhost/v1/room/"+id,{headers:{Upgrade:"websocket",Origin:orig,"Sec-WebSocket-Protocol":"meetopia-edge-v1, ticket."+ticket}});
 assert.equal((await mf.dispatchFetch("http://localhost/v1/match",{method:"OPTIONS",headers:{Origin:"https://untrusted.example"}})).status,403);
 assert.equal((await rpc(c,"direct-invite",{connectionId:"conn"})).code,"not_available");
 const call=await rpc(a,"direct-invite",{connectionId:"conn"});assert.equal(call.code,"calling");const inv=call.callId;
 assert.equal((await rpc(b,"direct-status")).code,"incoming");
 assert.equal((await rpc(a,"ticket",{roomId:inv})).code,"not_available");
 assert.equal((await rpc(c,"direct-answer",{callId:inv,accept:true})).code,"not_available");
 assert.equal((await rpc(b,"direct-answer",{callId:inv,accept:true})).code,"approved");
 assert.equal((await rpc(a,"direct-status")).roomId,inv);
 const old=(await rpc(a,"ticket",{roomId:inv})).ticket,ta=(await rpc(a,"ticket",{roomId:inv})).ticket,tb=(await rpc(b,"ticket",{roomId:inv})).ticket;
 assert.notEqual(old,ta);assert.equal((await ws(inv,old)).status,403);
 assert.equal((await ws(inv,ta,"https://untrusted.example")).status,403);
 assert.equal((await ws(inv,"0".repeat(64))).status,403);
 function client(res){assert.equal(res.status,101);assert.equal(res.headers.get("Sec-WebSocket-Protocol"),"meetopia-edge-v1");const socket=res.webSocket;sockets.push(socket);const messages=[];let closed=null;socket.addEventListener("message",e=>messages.push(JSON.parse(e.data)));socket.addEventListener("close",e=>{closed=e.code});socket.accept();return {socket,messages,get closed(){return closed},send:m=>socket.send(JSON.stringify(m))};}
 const A=client(await ws(inv,ta));assert.equal((await ws(inv,ta)).status,403);
 const B=client(await ws(inv,tb));assert.equal((await ws(inv,tb)).status,403);
 async function until(fn,ms=5000){const end=Date.now()+ms;while(Date.now()<end){if(fn())return;await new Promise(r=>setTimeout(r,25));}assert.fail("timeout");}
 await until(()=>A.messages.some(m=>m.type==="introduction")&&B.messages.some(m=>m.type==="introduction"));
 const offer={type:"offer",payload:{type:"offer",sdp:"synthetic"}};
 A.send(offer);await until(()=>A.messages.some(m=>m.code==="not_allowed"));
 A.send({type:"accept"});B.send({type:"accept"});await until(()=>A.messages.some(m=>m.type==="consented"));
 A.send(offer);await until(()=>B.messages.some(m=>m.type==="offer"));
 A.send({type:"room-chat",content:"must use saved Connection thread"});
 await until(()=>A.messages.filter(m=>m.code==="not_allowed").length>=2);
 assert.ok(!B.messages.some(m=>m.type==="room-chat"));
 blocked=true;await until(()=>A.closed===1008&&B.closed===1008,25000);
 t.diagnostic("PASS direct call consent, private ticket admission and live block revocation");
});
