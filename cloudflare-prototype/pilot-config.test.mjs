import test from "node:test";
import assert from "node:assert/strict";
import {stagingMode,localMode,allowedRequest,accountFetch,STAGING_WEB,PILOT_ORIGIN} from "./pilot-config.mjs";
const env={EDGE_ROOM_MODE:"staging",EDGE_PILOT_ENABLED:"true",EDGE_AUTH_MODE:"staging",EDGE_ACCOUNT_API_ORIGIN:STAGING_WEB,EDGE_ALLOWED_STAGING_ORIGIN:STAGING_WEB,EDGE_AUTH_SECRET:"test-only-key-for-config-check-1234567"};
test("pilot cannot activate without exact pinned staging configuration",()=>{
 assert.equal(stagingMode(env),true);
 assert.equal(allowedRequest(new URL(PILOT_ORIGIN+"/v1/match"),env),true);
 assert.equal(allowedRequest(new URL("https://meetopia-live.netlify.app/v1/match"),env),false);
 for(const override of [{EDGE_PILOT_ENABLED:"false"},{EDGE_AUTH_SECRET:""},{SOCKET_AUTH_SECRET:env.EDGE_AUTH_SECRET},{EDGE_ACCOUNT_API_ORIGIN:"https://meetopia-live.netlify.app"},{EDGE_ALLOWED_STAGING_ORIGIN:"https://evil.example"},{EDGE_TEST_ACCOUNT_API:{fetch(){}}}]){
  const bad={...env,...override};assert.equal(stagingMode(bad),false);assert.equal(allowedRequest(new URL(PILOT_ORIGIN),bad),false);
 }
 const local={EDGE_ROOM_MODE:"local-test",EDGE_TEST_ACCOUNT_API:{fetch(){}}};assert.equal(localMode(local),true);
 assert.equal(allowedRequest(new URL(PILOT_ORIGIN),local),false);assert.equal(allowedRequest(new URL("http://localhost"),local),true);
});
test("live gateway rejects alternate hosts and redirect following before network I/O",async()=>{
 await assert.rejects(accountFetch(env,"https://meetopia-live.netlify.app/api/internal/signaling/edge-account",{redirect:"manual"}));
 await assert.rejects(accountFetch(env,STAGING_WEB+"/api/internal/signaling/edge-account",{redirect:"follow"}));
 await assert.rejects(accountFetch({...env,EDGE_PILOT_ENABLED:"false"},STAGING_WEB+"/api/internal/signaling/edge-account",{redirect:"manual"}));
});
