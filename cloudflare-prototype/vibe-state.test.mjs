import test from 'node:test';
import assert from 'node:assert/strict';
import {startVibe,applyVibe,vibeSnapshot} from './vibe-state.mjs';
test('four rounds preserve private choices and require both current Bridge approvals',()=>{
 let s=startVibe('room','music-memories');const act=(role,type,fields={})=>{const n=applyVibe(s,role,{sessionId:'room',type,...fields});assert.ok(n);s=n;};
 assert.equal(applyVibe(s,'outsider',{sessionId:'room',type:'vibe-room-next'}),null);
 act('alpha','vibe-room-next');assert.equal(s.index,0);act('beta','vibe-room-next');assert.equal(s.index,1);
 act('alpha','vibe-room-answer',{choice:'explore'});assert.equal(vibeSnapshot(s,'beta').reveal,null);assert.equal(vibeSnapshot(s,'beta').myChoice,null);
 assert.equal(applyVibe(s,'alpha',{sessionId:'room',type:'vibe-room-next'}),null);
 act('beta','vibe-room-answer',{choice:'cozy'});assert.equal(vibeSnapshot(s,'beta').reveal[1].choice,'explore');
 for(let i=0;i<2;i++){act('alpha','vibe-room-next');act('beta','vibe-room-next');}
 assert.equal(s.index,3);act('alpha','vibe-room-contribute',{choice:'playlist'});assert.equal(vibeSnapshot(s,'beta').bridge.proposal,null);
 act('beta','vibe-room-contribute',{choice:'cafe'});act('alpha','vibe-room-approve',{revision:2,share:true});
 act('beta','vibe-room-contribute',{choice:'park'});assert.equal(s.approvals.length,0);
 assert.equal(applyVibe(s,'beta',{sessionId:'room',type:'vibe-room-approve',revision:2,share:true}),null);
 act('alpha','vibe-room-approve',{revision:3,share:true});act('beta','vibe-room-approve',{revision:3,share:true});
 assert.equal(s.completed,true);assert.deepEqual(s.finalCreation,{themeId:'music-memories',activity:'playlist',setting:'park'});
 assert.equal(applyVibe(s,'beta',{sessionId:'room',type:'vibe-room-contribute',choice:'city'}),null);
});
