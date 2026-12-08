const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const exportsObj={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../shared/edgeMediaLease.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:exportsObj,Date,setTimeout,clearTimeout});
const {createMediaLeaseWatchdog}=exportsObj;
function harness(){
 let now=1000,seq=0;const timers=new Map(),events=[];
 const clock={now:()=>now,set:(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:now+ms});return id},clear:id=>timers.delete(id)};
 const w=createMediaLeaseWatchdog({clock,getPeer:()=>({close:()=>events.push('peer-close')}),getStreams:()=>[{getTracks:()=>[{stop:()=>events.push('audio-stop')},{stop:()=>events.push('video-stop')}]},{getTracks:()=>[{stop:()=>events.push('remote-stop')}]}],closeSignaling:()=>events.push('socket-close'),onTerminated:r=>events.push(r)});
 function advance(ms,fire=true){now+=ms;if(fire)for(const [id,t] of [...timers])if(t.at<=now){timers.delete(id);t.fn()}}
 return {w,events,advance};
}
test('no media before both authorization and consent; lease renewal extends access',()=>{
 const {w,advance,events}=harness();assert.equal(w.canUseMedia(),false);
 w.receive({type:'authorization-lease',validForMs:15000});assert.equal(w.canUseMedia(),false);
 w.receive({type:'consented'});assert.equal(w.canUseMedia(),true);
 advance(10000);w.receive({type:'authorization-lease',validForMs:15000});
 advance(5000);assert.equal(w.canUseMedia(),true);
 advance(9251);assert.equal(w.canUseMedia(),false);assert.deepEqual(events,['peer-close','audio-stop','video-stop','remote-stop','socket-close','authorization-expired']);
 w.receive({type:'authorization-lease',validForMs:15000});assert.equal(w.canUseMedia(),false);assert.equal(events.length,6);
});
test('restriction, disconnect, invalid lease, and resumed foreground terminate idempotently',()=>{
 for(const action of [w=>w.receive({type:'account-restricted'}),w=>w.onTransportClosed(),w=>w.receive({type:'authorization-lease',validForMs:99999}),w=>w.dispose()]){
  const {w,events}=harness();w.receive({type:'authorization-lease',validForMs:15000});w.receive({type:'consented'});action(w);w.dispose();assert.equal(w.canUseMedia(),false);assert.equal(events.length,6);
 }
 const {w,advance,events}=harness();w.receive({type:'authorization-lease',validForMs:15000});w.receive({type:'consented'});advance(16000,false);w.onForeground();assert.equal(events.at(-1),'authorization-expired');
});
