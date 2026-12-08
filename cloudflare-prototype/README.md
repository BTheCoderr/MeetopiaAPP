# Cloudflare edge prototype (not production)
 
Isolated from the v3 release. Native JSON WebSockets, not Socket.IO. One fixed synthetic two-seat room; distinct secret-authenticated alpha/beta seats, mutual consent, WebRTC offer/answer/ICE relay only, bounded messages, hibernating socket attachments and fail-closed disconnect. No account or database access, chat, media, TURN provisioning, reports or real user traffic. The two secrets must be configured separately as Worker secrets (minimum 32 characters, different values). Leave unset until controlled testing. Never use production secrets or pass them in URLs. Native/browser clients are unchanged.

## Deploy
Cloudflare API module upload, main_module worker.mjs, second module policy.mjs, compatibility date 2026-12-08, binding SYNTHETIC_ROOM (durable_object_namespace, class SyntheticRoom), initial SQLite migration new_sqlite_classes=["SyntheticRoom"], tag v1. No paid subscriptions, custom domain or TURN provisioning. Use the existing meetopia-edge-prototype only. Do not rerun initial migration after first upload.

## Verify
node --test cloudflare-prototype/policy.test.mjs checks pure protocol rules. It is not Workers runtime testing. Verify /health separately. For real synthetic socket testing, set distinct test secrets in Worker settings and use Node WebSocket clients with Authorization headers, never in URLs. Confirm duplicate seat rejected, offer before mutual consent denied, two accepts unlock relay, malformed/oversized/rate-limited frames denied, disconnect closes peer, expiration and hibernation. Disable test secrets when finished. Use Cloudflare runtime tests before feature parity work.

Production gate: parity with existing authenticated Socket.IO protocol (vibe-room-hello, find-user, introduction-response, Vibe Room rounds/Bridge, direct connections, durable messages, report/block, moderation revalidation, recovery), web and native adapters, two-account Wi-Fi/cellular tests, quotas and rollback. Do not merge or migrate production.

## Matchmaking policy port
`matchmaking.mjs` is a pure, deterministic queue/invitation state machine ported from the current server's Chemistry Passport and theme catalog. It supports theme partitioning, score selection, caller-provided eligibility/block checks, duplicate prevention, bounded queues, search/invitation expiry, cancellation and mutual consent. It is not wired to the Worker or production auth; approval is not a signaling capability. Next step: atomic Durable Object storage and alarms, trusted account claims, revalidation and room-scoped authorization.

## Durable matchmaking storage
SyntheticMatchQueue is internal RPC only; fixed synthetic identities, SQLite-backed queue/invitation state, expiry alarms and partition isolation. The separate local harness must never be uploaded. An approved invitation is still not a signaling capability. Production needs a trusted account-level search lease across partitions, live moderation/block revalidation, server-owned room handoff, and disconnect/reconnect policy. The runtime test restarts the local runtime against the same storage directory and verifies persisted state, concurrency and alarm scheduling/cleanup; it does not force actual alarm delivery.

## Private room handoff
After mutual invitation approval the queue atomically persists a 10-minute synthetic room lease with a 30-second admission window. Each participant has a single-use seat claim; no outsider or other partition can join. The separate room DO preserves the existing explicit room consent gate. All routing is in the local-only harness, not the public Worker. Queue cancellation revokes unclaimed seats but does not yet disconnect active media; live moderation revocation, cross-partition account leases, explicit room cleanup, and production identity/transport remain mandatory before deployment to real users. No automatic seat recovery after a failed upgrade: fail closed.
