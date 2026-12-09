export const ROLES = ["alpha","beta"];
export const SIGNALS = new Set(["offer","answer","ice"]);
export function canRelay(self, peer, now=Date.now()) {
  return Boolean(self && peer && ROLES.includes(self.role) && ROLES.includes(peer.role) && self.role!==peer.role && self.accepted===true && peer.accepted===true && self.expires>now && peer.expires>now);
}
export function validSignal(msg) {
  if(!msg || !SIGNALS.has(msg.type) || !msg.payload || typeof msg.payload!=="object" || Array.isArray(msg.payload)) return false;
  if(msg.type==="ice") return typeof msg.payload.candidate==="string" && msg.payload.candidate.length<=4096;
  return msg.payload.type===msg.type && typeof msg.payload.sdp==="string" && msg.payload.sdp.length<=28000;
}
export function rateLimit(state, now=Date.now()) {
  const current=now-state.window>=10000?{...state,window:now,count:0}:state;
  return {...current,count:current.count+1};
}
