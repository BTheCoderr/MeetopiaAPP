const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
test('thread watcher derives ownership, deduplicates and clears presence on authorization failure',async()=>{
 const ex={},tasks=[];vm.runInNewContext(ts.transpileModule(fs.readFileSync('shared/edgeThread.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:ex,setTimeout:f=>{tasks.push(f);return tasks.length},clearTimeout:()=>{},Date})
 const messages=[],reads=[],presence=[],states=[];let denied=false;let unavailable=0
 const client={threadHeartbeat:async()=>({code:'ok'}),threadSnapshot:async()=>denied?{code:'not_available'}:{code:'ok',peerId:'peer',messages:[{id:'m',senderId:'peer',receiverId:'me',content:'hello',createdAt:'2026-12-08',readAt:'2026-12-09'}]},threadActivity:async()=>({code:'ok',online:true,typing:false})}
 const watcher=ex.watchEdgeThread({client,connectionId:'conn',otherUserId:'peer',isForeground:()=>true,onMessage:m=>messages.push(m),onRead:(ids,at)=>reads.push([ids,at]),onPresence:v=>presence.push(v),onTyping:()=>{},onConnected:v=>states.push(v),onUnavailable:()=>unavailable++})
 await new Promise(setImmediate);assert.equal(messages.length,1);assert.equal(messages[0].mine,false);assert.equal(reads.length,1);await tasks.shift()();assert.equal(messages.length,1);denied=true;await tasks.shift()();assert.equal(unavailable,1);assert.equal(presence.at(-1),false);watcher.dispose()
})
