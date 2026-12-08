import test from "node:test";
import assert from "node:assert/strict";
import {canRelay,validSignal,rateLimit} from "./policy.mjs";
const now=1000, a={role:"alpha",accepted:true,expires:2000},b={role:"beta",accepted:true,expires:2000};
test("mutual consent required",()=>{assert.equal(canRelay(a,b,now),true);assert.equal(canRelay({...a,accepted:false},b,now),false);assert.equal(canRelay(a,{...b,accepted:false},now),false);assert.equal(canRelay(a,null,now),false);});
test("distinct valid roles and nonexpired membership",()=>{assert.equal(canRelay(a,a,now),false);assert.equal(canRelay(a,{...b,role:"unknown"},now),false);assert.equal(canRelay(a,{...b,expires:now},now),false);});
test("relay payload validation",()=>{assert.ok(validSignal({type:"offer",payload:{type:"offer",sdp:"test"}}));assert.ok(validSignal({type:"ice",payload:{candidate:"test"}}));assert.equal(validSignal({type:"offer",payload:{type:"answer",sdp:"test"}}),false);assert.equal(validSignal({type:"chat",payload:{text:"test"}}),false);assert.equal(validSignal({type:"ice",payload:{candidate:"x".repeat(4097)}}),false);});
test("message window resets",()=>{assert.equal(rateLimit({window:0,count:60},1000).count,61);assert.equal(rateLimit({window:0,count:60},10000).count,1);});
