import test from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {Miniflare} from "miniflare";
test("approved invitation grants only its two members a private room",{timeout:60000},async t=>{
 const mf=new Miniflare({modules:true,scriptPath:fileURLToPath(new URL("./match-queue-harness.mjs",import.meta.url)),compatibilityDate:"2026-07-30",cf:false,durableObjects:{MATCH_QUEUE:{className:"SyntheticMatchQueue",useSQLite:true},MATCHED_ROOM:{className:"SyntheticMatchedRoom",useSQLite:true}}});
 const sockets=[];t.after(async()=>{for(const ws of sockets){try{ws.close(1000,"done")}catch{}}await mf.dispose()});
 const rpc=async(op,id,extra={})=>(await mf.dispatchFetch("http://localhost/queue",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,id,...extra})})).json();
 const theme="music-memories";
 const room=(member,id,partition="local")=>mf.dispatchFetch("http://localhost/room?"+new URLSearchParams({member,room:id,partition}),{headers:{Upgrade:"websocket"}});
 await rpc("join","alpha",{theme});
 const invite=(await rpc("join","beta",{theme})).invitation,id=invite.id;
 assert.equal((await room("alpha",id)).status,403);
 await rpc("answer","alpha",{invitationId:id,accept:true});
 assert.equal((await room("alpha",id)).status,403);
 const approval=await rpc("answer","beta",{invitationId:id,accept:true});
 assert.equal(approval.roomId,id);
 assert.equal((await room("gamma",id)).status,403);
 assert.equal((await room("alpha",id,"other")).status,403);
 assert.equal((await room("alpha","invalid")).status,403);
 function connect(res){assert.equal(res.status,101);const ws=res.webSocket;assert.ok(ws);sockets.push(ws);const inbox=[];ws.addEventListener("message",e=>inbox.push(JSON.parse(e.data)));ws.accept();return {ws,inbox,send:m=>ws.send(JSON.stringify(m))};}
 const A=connect(await room("alpha",id));assert.equal((await room("alpha",id)).status,403);
 const B=connect(await room("beta",id));
 async function until(fn){for(let i=0;i<250;i++){if(fn())return;await new Promise(r=>setTimeout(r,20))}assert.fail("message timeout")}
 await until(()=>A.inbox.some(m=>m.type==="introduction")&&B.inbox.some(m=>m.type==="introduction"));
 const offer={type:"offer",payload:{type:"offer",sdp:"synthetic"}};
 A.send(offer);await until(()=>A.inbox.some(m=>m.code==="not_allowed"));
 A.send({type:"accept"});B.send({type:"accept"});await until(()=>A.inbox.some(m=>m.type==="consented")&&B.inbox.some(m=>m.type==="consented"));
 A.send(offer);await until(()=>B.inbox.some(m=>m.type==="offer"));
 A.ws.close(1000,"done");await until(()=>B.inbox.some(m=>m.type==="peer-left"));
 assert.equal((await room("alpha",id)).status,403);
 await rpc("leave","alpha");
 t.diagnostic("PASS preapproval, stranger, cross-partition, forged room and seat replay denied; approved two-client signal relay passed");
});
