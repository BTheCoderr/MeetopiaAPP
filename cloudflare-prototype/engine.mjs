// Isolated synthetic matchmaking experiment. Not a production auth or transport implementation.
export const empty = () => ({ waiting: [], pairs: [] });
const TTL = 90_000;
const validId = id => typeof id === 'string' && /^test-[a-z0-9-]{1,40}$/.test(id);
const validInterest = i => typeof i === 'string' && /^[a-z0-9-]{1,32}$/.test(i);
export function step(previous, event, now = Date.now()) {
  const state = structuredClone(previous);
  state.waiting = state.waiting.filter(x => x.expires > now);
  state.pairs = state.pairs.filter(x => x.expires > now);
  const result = (ok, code, extra = {}) => ({ state, result: { ok, code, ...extra } });
  if (!event || !validId(event.user)) return result(false, 'invalid_identity');
  const user = event.user, pair = state.pairs.find(p => p.users.includes(user));
  if (event.type === 'leave') {
    state.waiting = state.waiting.filter(x => x.user !== user);
    if (pair) state.pairs = state.pairs.filter(p => p.id !== pair.id);
    return result(true, 'left');
  }
  if (event.type === 'join') {
    if (pair || state.waiting.some(x => x.user === user)) return result(false, 'already_searching_or_paired');
    if (!Array.isArray(event.interests) || event.interests.length < 1 || event.interests.length > 12 || !event.interests.every(validInterest)) return result(false, 'invalid_interests');
    const interests = [...new Set(event.interests)];
    const peer = state.waiting.find(x => x.user !== user && x.interests.some(i => interests.includes(i)));
    if (!peer) {
      if (state.waiting.length >= 100) return result(false, 'queue_full');
      state.waiting.push({ user, interests, expires: now + TTL });
      return result(true, 'waiting');
    }
    if (state.pairs.length >= 100) return result(false, 'queue_full');
    state.waiting = state.waiting.filter(x => x.user !== peer.user);
    const p = { id: crypto.randomUUID(), users: [peer.user, user], accepted: [], expires: now + TTL };
    state.pairs.push(p);
    return result(true, 'invitation', { invitationId: p.id });
  }
  if (!pair || event.invitationId !== pair.id) return result(false, 'not_a_member');
  if (event.type === 'respond') {
    if (pair.accepted.length === 2) return result(false, 'already_active');
    if (event.accept !== true) {
      state.pairs = state.pairs.filter(p => p.id !== pair.id);
      return result(true, 'declined');
    }
    if (!pair.accepted.includes(user)) pair.accepted.push(user);
    if (pair.accepted.length === 2) { pair.expires = now + 10 * 60_000; return result(true, 'active'); }
    return result(true, 'awaiting_peer');
  }
  if (event.type === 'relay') {
    if (pair.accepted.length !== 2 || !pair.users.includes(event.to) || user === event.to) return result(false, 'relay_denied');
    if (!['offer','answer','ice'].includes(event.kind)) return result(false, 'unsupported_signal');
    return result(true, 'relay_authorized');
  }
  return result(false, 'unknown_event');
}
export function syntheticCheck() {
  let state = empty();
  const run = event => { const next = step(state,event,1000); state=next.state; return next.result; };
  const a='test-a', b='test-b', c='test-c';
  const check = (condition,name) => { if(!condition) throw Error(name); };
  check(run({type:'join',user:a,interests:['chess']}).code==='waiting','waiting');
  check(!run({type:'join',user:a,interests:['chess']}).ok,'duplicate');
  check(run({type:'join',user:c,interests:['music']}).code==='waiting','compatibility');
  const {invitationId} = run({type:'join',user:b,interests:['chess']});
  check(!!invitationId,'invite');
  const relay = {type:'relay',user:a,to:b,kind:'offer',invitationId};
  check(!run(relay).ok,'pre-consent');
  check(!run({type:'respond',user:c,invitationId,accept:true}).ok,'outsider');
  check(run({type:'respond',user:a,invitationId,accept:true}).code==='awaiting_peer','first consent');
  check(!run(relay).ok,'single consent');
  check(run({type:'respond',user:b,invitationId,accept:true}).code==='active','mutual consent');
  check(run(relay).ok,'authorized relay');
  check(!run({...relay,to:c}).ok,'wrong peer');
  check(run({type:'leave',user:b}).ok,'leave');
  check(!run(relay).ok,'revoked relay');
  return { passed: 13 };
}
