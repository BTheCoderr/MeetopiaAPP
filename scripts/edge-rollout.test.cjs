const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const exports_={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('shared/edgeRollout.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:exports_})
test('account-specific transport selection is fail-closed on outages',async()=>{
 const select=exports_.selectEdgeRoute
 assert.equal(await select(false,async()=>{throw Error('must not probe')}),'legacy')
 assert.equal(await select(true,async()=>200),'edge')
 for(const status of [401,403,404])assert.equal(await select(true,async()=>status),'legacy')
 for(const status of [429,500,503,302,0])assert.equal(await select(true,async()=>status),'unavailable')
 assert.equal(await select(true,async()=>{throw Error('offline')}),'unavailable')
})
