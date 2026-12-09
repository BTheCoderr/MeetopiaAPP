// Exact host pins for the existing isolated pilot. Never target production.
// Test mode is restricted to local runtime harnesses with an injected mock.
export const STAGING_WEB="https://meetopia-stage-web-e25e.onrender.com";
export const PILOT_ORIGIN="https://meetopia-edge-prototype.meetopia-baheem.workers.dev";
export function localMode(env){return env.EDGE_ROOM_MODE==="local-test"&&!!env.EDGE_TEST_ACCOUNT_API;}
export function stagingMode(env){
 return env.EDGE_ROOM_MODE==="staging"&&env.EDGE_PILOT_ENABLED==="true"&&env.EDGE_AUTH_MODE==="staging"&&
 env.EDGE_ACCOUNT_API_ORIGIN===STAGING_WEB&&env.EDGE_ALLOWED_STAGING_ORIGIN===STAGING_WEB&&
 typeof env.EDGE_AUTH_SECRET==="string"&&env.EDGE_AUTH_SECRET.length>=32&&env.EDGE_AUTH_SECRET!==env.SOCKET_AUTH_SECRET&&!env.EDGE_TEST_ACCOUNT_API;
}
export function accountMode(env){return localMode(env)||stagingMode(env);}
export async function accountFetch(env,url,init){
 if(localMode(env))return env.EDGE_TEST_ACCOUNT_API.fetch(url,init);
 if(!stagingMode(env)||![STAGING_WEB+"/api/internal/signaling/edge-account",...(env.EDGE_DIRECT_CALL_ENABLED==="true"?[STAGING_WEB+"/api/internal/signaling/edge-connection"]:[]),...(env.EDGE_MUTUAL_VIBE_ENABLED==="true"?[STAGING_WEB+"/api/internal/signaling/edge-mutual-vibe"]:[])].includes(url)||init?.redirect!=="manual")throw new Error("staging gateway unavailable");
 return fetch(url,init);
}
export function allowedRequest(url,env){
 return localMode(env)?url.hostname==="localhost":stagingMode(env)&&url.origin===PILOT_ORIGIN;
}
