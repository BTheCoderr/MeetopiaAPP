# Edge pilot deployment checklist (not production)

Do not merge or deploy the v3 release from this branch. Never provision paid plans or copy production secrets. Existing Render staging DB must be verified throwaway and non-production before enabling.

## Disabled deployment first

Use account-room-worker.mjs as main module. Include only account-match-queue.mjs, guarded-room.mjs, account-auth.mjs, matchmaking.mjs, policy.mjs and pilot-config.mjs. Do not upload local harnesses, tests or fixture workers. Existing SyntheticRoom namespace must be preserved if reusing the same Worker; export the existing class via its original worker module and use additive migrations, not a deletion. Prefer a separate reviewed disabled deployment until the namespace migration is confirmed. Keep workers.dev and preview URLs disabled; EDGE_PILOT_ENABLED=false; no secret configured.

## Configuration gate
- Render staging branch: integrate the edge changes onto the latest isolated staging branch, preserving the staging DB guard and current release QA. Verify the database is not production and no live mail delivery is enabled.
- On the staging web service only: MEETOPIA_DEPLOY_ENV=staging, EDGE_AUTH_ENABLED=true, EDGE_PILOT_USER_IDS=<explicit synthetic test IDs>, NEXT_PUBLIC_MEETOPIA_EDGE_ENABLED=true, NEXT_PUBLIC_EDGE_SIGNALING_URL=https://meetopia-edge-prototype.meetopia-baheem.workers.dev.
- Generate one dedicated 32+ character EDGE_AUTH_SECRET locally and set it privately in the staging web service and Worker secret settings. Never put it in Git or chat. Never reuse SOCKET_AUTH_SECRET.
- Worker: EDGE_ROOM_MODE=staging, EDGE_AUTH_MODE=staging, EDGE_ACCOUNT_API_ORIGIN and EDGE_ALLOWED_STAGING_ORIGIN both https://meetopia-stage-web-e25e.onrender.com. Only enable EDGE_PILOT_ENABLED and public workers.dev after verifying test accounts and no production DB.
- Native: staging build flags and exact staging API/edge URLs, no production EAS build.
- Confirm a nonallowlisted account fails, both approved accounts can consent and call, browser and iOS media actually flows, both sides close on block/logout/suspension, and background teardown works. No real users.
- TURN and product parity remain separate gates. Do not retire Render.

Rollback: disable EDGE_PILOT_ENABLED and workers.dev, remove the edge key and allowlist from staging, revert staging deployment only. No production changes.
