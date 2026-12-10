const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
test('safety target comes from authenticated introduction and survives local call termination',async()=>{
 const ex={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('shared/edgePilot.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:ex,setTimeout:()=>1,clearTimeout:()=>{},Date,Promise})
 let events,state,leaves=0,mediaOpened=0
 const client={join:async()=>({code:'approved',roomId:'room'}),openRoom:async(_id,o)=>{events=o;return{leave:()=>leaves++,dispose:()=>{},accept:()=>true,canUseMedia:()=>true}},leave:async()=>{leaves++}}
 const pilot=ex.createEdgePilot({client,onState:s=>state=s,prepareMedia:async()=>{mediaOpened++;throw Error('not expected')}})
 assert.equal(pilot.safetyTarget(),null);await pilot.start('theme')
 events.onEvent({type:'introduction',peerUserId:'peer123'});assert.equal(pilot.safetyTarget(),'peer123')
 pilot.confirm();assert.equal(state.phase,'accepted');assert.equal(pilot.safetyTarget(),'peer123')
 pilot.leave();assert.equal(leaves,1);assert.equal(state.phase,'ended');assert.equal(pilot.safetyTarget(),'peer123');assert.equal(mediaOpened,0)
 events.onEvent({type:'introduction',peerUserId:'other'});assert.equal(pilot.safetyTarget(),'peer123')
})
