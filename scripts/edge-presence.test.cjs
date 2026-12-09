const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
test('list presence is bounded, skips denied connections and clears on background or disposal',async()=>{
 const ex={},tasks=[];vm.runInNewContext(ts.transpileModule(fs.readFileSync('shared/edgePresence.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:ex,setTimeout:f=>{tasks.push(f);return tasks.length},clearTimeout:()=>{}})
 let foreground=true,denied=false;const output=[],beats=[],calls=[]
 const client={threadHeartbeat:async id=>{beats.push(id);return{code:id==='a'?'not_available':'ok'}},threadPresence:async id=>{calls.push(id);return{code:denied||id==='a'?'not_available':'ok',online:true}}}
 const watcher=ex.watchEdgePresence({client,connectionIds:['a','b','b','invalid id'],isForeground:()=>foreground,onPresence:v=>output.push(JSON.stringify(v))})
 await new Promise(setImmediate);assert.equal(output.at(-1),'{"a":false,"b":true}');assert.deepEqual(beats,['a','b']);assert.deepEqual(calls,['a','b'])
 denied=true;await tasks.shift()();await new Promise(setImmediate);assert.equal(output.at(-1),'{"a":false,"b":false}')
 foreground=false;const n=calls.length;await tasks.shift()();await new Promise(setImmediate);assert.equal(calls.length,n);watcher.dispose();assert.equal(output.at(-1),'{"a":false,"b":false}')
})
