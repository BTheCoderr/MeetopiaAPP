const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const exportsObj={};const tasks=new Map();let seq=0
vm.runInNewContext(ts.transpileModule(fs.readFileSync('shared/edgePilot.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:exportsObj,setTimeout:fn=>{tasks.set(++seq,fn);return seq},clearTimeout:id=>tasks.delete(id),Date,Promise})
test('outgoing calls use direct RPC and cancellation, not random matchmaking',async()=>{
 const seen=[];let state;const client={directInvite:async id=>{seen.push(id);return{code:'calling',callId:'call1',expiresAt:Date.now()+30000}},directCancel:async id=>{seen.push(id);return{code:'cancelled'}},directStatus:async()=>({code:'idle'}),leave:async()=>{seen.push('leave')}}
 const p=exportsObj.createEdgePilot({client,onState:s=>state=s,prepareMedia:async()=>{throw Error('media must not open')}})
 await p.callConnection('conn1');assert.equal(state.phase,'calling');await p.cancelCall();assert.equal(state.phase,'idle');assert.deepEqual(seen,['conn1','call1']);p.dispose()
})
test('incoming calls wait for explicit recipient answer',async()=>{
 const seen=[];let state;const client={directStatus:async()=>({code:'incoming',callId:'call2',connectionId:'conn2',expiresAt:Date.now()+30000}),directAnswer:async(id,accept)=>{seen.push([id,accept]);return{code:'declined'}},leave:async()=>{}}
 const p=exportsObj.createEdgePilot({client,onState:s=>state=s,prepareMedia:async()=>{throw Error('media must not open')}})
 p.watchCalls();const [id,fn]=[...tasks.entries()].at(-1);tasks.delete(id);await fn();assert.equal(state.phase,'incoming');assert.equal(seen.length,0);await p.answerCall(false);assert.equal(state.phase,'idle');assert.deepEqual(seen,[['call2',false]]);p.dispose()
})
