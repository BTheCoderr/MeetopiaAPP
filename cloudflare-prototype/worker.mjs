import { DurableObject } from 'cloudflare:workers';
import { empty, step, syntheticCheck } from './engine.mjs';
export class SyntheticMatchmaker extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL)');
  }
  // RPC-only; not routed from public HTTP. Store only synthetic identities.
  apply(event) {
    return this.ctx.storage.transactionSync(() => {
      const row = this.ctx.storage.sql.exec('SELECT json FROM state WHERE id=1').toArray()[0];
      const next = step(row ? JSON.parse(row.json) : empty(), event);
      this.ctx.storage.sql.exec('INSERT INTO state (id,json) VALUES (1,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json',JSON.stringify(next.state));
      return next.result;
    });
  }
  probe() {
    const sqlite = this.ctx.storage.sql.exec('SELECT 1 AS ok').one().ok === 1;
    return { sqlite, ...syntheticCheck() };
  }
}
export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.pathname !== '/health') return new Response('Not found',{status:404});
    try {
      const probe = await env.MATCHMAKER.getByName('synthetic-health').probe();
      return Response.json({ service:'meetopia-edge-prototype', mode:'synthetic-only', status:probe.sqlite?'ok':'error', signalingReady:false, ...probe },{status:probe.sqlite?200:503,headers:{'Cache-Control':'no-store'}});
    } catch { return Response.json({status:'error',signalingReady:false},{status:503}); }
  }
};
