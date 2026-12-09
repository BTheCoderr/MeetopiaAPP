// Exact host pins for the existing isolated pilot. Never target production.
// Test mode is restricted to local runtime harnesses with an injected mock.
export const STAGING_WEB="https://meetopia-stage-web-e25e.onrender.com";
export const PILOT_ORIGIN="https://meetopia-edge-prototype.meetopia-baheem.workers.dev";
export const PRODUCTION_WEB="https://meetopia-live.netlify.app";
export const PRODUCTION_EDGE="https://meetopia-edge-production.meetopia-baheem.workers.dev";
export function localMode(env){return env.EDGE_ROOM_MODE==="local-test"&&!!env.EDGE_TEST_ACCOUNT_API;}
export function stagingMode(env){
 return env.EDGE_ROOM_MODE==="staging"&&env.EDGE_PILOT_ENABLED==="true"&&env.EDGE_AUTH_MODE==="staging"&&
 env.EDGE_ACCOUNT_API_ORIGIN===STAGING_WEB&&env.EDGE_ALLOWED_STAGING_ORIGIN===STAGING_WEB&&
 typeof env.EDGE_AUTH_SECRET==="string"&&env.EDGE_AUTH_SECRET.length>=32&&env.EDGE_AUTH_SECRET!==env.SOCKET_AUTH_SECRET&&!env.EDGE_TEST_ACCOUNT_API;
}
export function productionMode(env){
 return env.EDGE_ROOM_MODE==="production-pilot"&&env.EDGE_AUTH_MODE==="production"&&env.EDGE_PRODUCTION_PILOT_ENABLED==="true"&&
 env.EDGE_ACCOUNT_API_ORIGIN===PRODUCTION_WEB&&env.EDGE_ALLOWED_PRODUCTION_ORIGIN===PRODUCTION_WEB&&
 typeof env.EDGE_AUTH_SECRET==="string"&&env.EDGE_AUTH_SECRET.length>=32&&env.EDGE_AUTH_SECRET!==env.SOCKET_AUTH_SECRET&&!env.EDGE_TEST_ACCOUNT_API;
}
export function accountMode(env){return localMode(env)||stagingMode(env)||productionMode(env);}
export function accountPartition(env){return productionMode(env)?"production-pilot":"staging-pilot";}
export function edgeAudience(env){return productionMode(env)?"meetopia-edge-production":"meetopia-edge-staging";}
export function allowedBrowserOrigin(origin,env){
 return !origin||(productionMode(env)?origin===PRODUCTION_WEB:origin===env.EDGE_ALLOWED_STAGING_ORIGIN||(stagingMode(env)&&origin===PILOT_ORIGIN));
}
export async function accountFetch(env,url,init){
 if(localMode(env))return env.EDGE_TEST_ACCOUNT_API.fetch(url,init);
 const origin=productionMode(env)?PRODUCTION_WEB:stagingMode(env)?STAGING_WEB:null;
 if(!origin||![origin+"/api/internal/signaling/edge-account",...(env.EDGE_DIRECT_CALL_ENABLED==="true"?[origin+"/api/internal/signaling/edge-connection"]:[]),...(env.EDGE_MUTUAL_VIBE_ENABLED==="true"?[origin+"/api/internal/signaling/edge-mutual-vibe"]:[])].includes(url)||init?.redirect!=="manual")throw new Error("staging gateway unavailable");
 return fetch(url,init);
}
export function allowedRequest(url,env){
 return localMode(env)?url.hostname==="localhost":productionMode(env)?url.origin===PRODUCTION_EDGE:stagingMode(env)&&url.origin===PILOT_ORIGIN;
}
