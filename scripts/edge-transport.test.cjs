const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function load(file,modules={}){
 const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../shared',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:n=>modules[n],Date,setTimeout,clearTimeout,AbortController,fetch,JSON});return exports;
}
const {createEdgeClient,EDGE_PILOT_ORIGIN,EDGE_PRODUCTION_ORIGIN}=load('edgeTransport.ts',{'./edgeMediaLease':load('edgeMediaLease.ts')});
test('transport hides credentials from URL, requires consent and a lease, and closes media on revocation',async()=>{
 const id='12345678-1234-1234-1234-123456789abc', ticket='a'.repeat(64), events=[], frames=[], sent=[];
 const socket={readyState:0,protocol:'meetopia-edge-v1',onopen:null,onmessage:null,onerror:null,onclose:null,send:data=>frames.push(JSON.parse(data)),close(){this.readyState=3;events.push('socket');this.onclose?.()}};
 const client=createEdgeClient({origin:EDGE_PILOT_ORIGIN,getToken:async()=>({token:'test-signed-token',expiresAt:Date.now()+240000}),request:async(url,init)=>{
 assert.equal(url,EDGE_PILOT_ORIGIN+'/v1/match');assert.equal(init.headers.Authorization,'Bearer test-signed-token');assert.equal(init.credentials,'omit');sent.push(JSON.parse(init.body));
 return Response.json({code:'ticket',ticket,expiresAt:Date.now()+15000});
 },socketFactory:(url,p)=>{assert.equal(url,EDGE_PILOT_ORIGIN.replace('https:','wss:')+'/v1/room/'+id);assert.deepEqual(Array.from(p),['meetopia-edge-v1','ticket.'+ticket]);return socket}});
 const room=await client.openRoom(id,{getPeer:()=>({close:()=>events.push('peer')}),getStreams:()=>[{getTracks:()=>[{stop:()=>events.push('track')}]}],onEvent:e=>events.push(e.type),onTerminated:r=>events.push(r)});
 try {
 socket.readyState=1;socket.onopen();
 assert.equal(room.sendVibe('vibe-room-next'),false);assert.equal(room.accept(),false);assert.equal(room.sendSignal('offer',{}),false);
 const emit=m=>socket.onmessage({data:JSON.stringify(m)});
 emit({type:'authorization-lease',validForMs:15000});emit({type:'introduction'});
 assert.equal(room.accept(),true);assert.equal(room.sendSignal('offer',{}),false);
 emit({type:'consented'});assert.equal(room.sendSignal('offer',{sdp:'synthetic'}),true);assert.equal(room.sendVibe('vibe-room-answer',{choice:'explore'}),true);assert.equal(frames.at(-1).sessionId,id);
 emit({type:'account-restricted'});assert.equal(room.sendSignal('ice',{}),false);assert.equal(room.sendVibe('vibe-room-next'),false);
 assert.deepEqual(events.slice(-4),['peer','track','socket','account-restricted']);
 assert.deepEqual(frames.map(f=>f.type),['accept','offer','vibe-room-answer']);
 assert.equal(sent[0].op,'ticket');
 }finally{room.dispose()}
});
test('production and arbitrary endpoints are rejected',()=>{
 assert.throws(()=>createEdgeClient({origin:'https://meetopia-live.netlify.app',getToken:async()=>{},socketFactory:()=>{}}));
});

test('production worker requires explicit production pilot mode',()=>{
 const opts={getToken:async()=>{},socketFactory:()=>{}};
 assert.throws(()=>createEdgeClient({...opts,origin:EDGE_PRODUCTION_ORIGIN}));
 assert.throws(()=>createEdgeClient({...opts,origin:EDGE_PILOT_ORIGIN,productionPilot:true}));
 assert.ok(createEdgeClient({...opts,origin:EDGE_PRODUCTION_ORIGIN,productionPilot:true}));
});
