import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,step,syntheticCheck} from './engine.mjs';
test('synthetic mutual consent and peer isolation',()=>assert.equal(syntheticCheck().passed,13));
test('expiry, decline, unsupported identities',()=>{
  let state=empty(); const run=(e,t)=>{const n=step(state,e,t);state=n.state;return n.result};
  assert.equal(run({type:'join',user:'real-user',interests:['chess']},0).ok,false);
  assert.equal(run({type:'join',user:'test-a',interests:['chess']},0).code,'waiting');
  assert.equal(run({type:'join',user:'test-b',interests:['chess']},90001).code,'waiting');
  const invite=run({type:'join',user:'test-a',interests:['chess']},90002);
  assert.equal(run({type:'respond',user:'test-a',invitationId:invite.invitationId,accept:false},90003).code,'declined');
  assert.equal(run({type:'relay',user:'test-b',to:'test-a',invitationId:invite.invitationId,kind:'offer'},90004).ok,false);
});
