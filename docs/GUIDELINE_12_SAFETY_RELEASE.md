# Guideline 1.2 safety increment — NOT cleared for release
Base: consolidated editorial PR #40. No production changes or paid services.

## Implemented in this increment
- A single server policy covers live Socket.IO chat, stored Connection messages, usernames and editable profile fields. Rejected text is not relayed/persisted by these routes. Clients wait for a live-message acknowledgement and show rejection instead of falsely displaying sent text.
- Deterministic English baseline, not semantic AI, universal profanity detection, or live audio/video moderation. False positives/negatives and non-English coverage require review. Report details are intentionally exempt to preserve evidence.
- Protected `/moderation` review console uses a separate high-entropy server-only `MODERATION_ADMIN_TOKEN` (minimum 32 characters), kept only in client component memory. No token in URLs, browser storage, or public env. API fails closed without token. Reports remain stored in Prisma Report; oldest pending first, status review/dismiss/reopen. No account action implied by status.
- Optional server-only email alert after durable report save; configure REPORT_EMAIL_ENABLED=true, REPORT_EMAIL_PROVIDER=smtp2go or resend, REPORT_FROM_EMAIL, REPORT_NOTIFY_EMAIL (owner confirmed ermias6822@gmail.com for production), and provider API key. Never set staging to the production inbox. CI never sends real mail. Email is supplemental, not a reliable queue; failed alerts must be caught by manual queue checks. Twenty reports/hour/account soft cap is not atomic.

## Required before any public beta / Apple submission
1. Owner designates moderator and backup, reviews queue at least twice daily, targets urgent safety triage promptly and all reports within 24 hours. Confirm staffing before publishing any SLA; no unsupported promise of 24/7 monitoring.
2. Add account suspension/ban with durable audit history and enforced revocation on HTTP, existing signaling connections, active rooms and token reconnects. Add secure content removal and report evidence workflow. Do not treat the review-status buttons as enforcement.
3. Unify legacy socket report persistence with account-backed queue; verify all entry points use durable account reports. Verify abuse limits and authorization.
4. Test real alert delivery with explicit approval; confirm dashboard access, no unauthenticated data leak, on-call handoff, appeal and privacy/retention policy.
5. Audit remaining UGC paths, including profile images/media if enabled. Live audio/video is not filtered here; assess appropriate safeguards, including prevention/removal of nonconsensual intimate imagery, immediate report/block/leave and incident response. No recording or AI monitoring claimed.
6. Test all three device pairings, restricted networks, adverse behavior and revocation; record screenshots and genuine beta feedback.
7. Run integrated safety tests against isolated staging. Do not claim guideline approval based on source or unit tests alone.

Official requirements: https://developer.apple.com/app-store/review/guidelines/#1.2

## Account enforcement increment
- Moderator can suspend, ban or reinstate against a report with a required reason. Transactional status/version change and action history; no automated bans. Restricted sessions cannot use ordinary authenticated APIs; a previously authenticated restricted account can still use password-confirmed deletion, and support must handle deletion if signed out. Reinstatement invalidates old cookies. Signal handshakes check database status/version, and established signaling sockets are rechecked every 15 seconds (5-second request timeout; fail closed on unavailable check). Honest clients tear down media on disconnect/peer-left; this is not remote control of malicious peer-to-peer clients. Requires coordinated API and signaling rollout after the additive migration; old signed tokens must be refreshed. No production migration performed.
- Native TURN fallback retains configured TURN and supports comma-separated URLs. Existing public build-time credentials are not secure long-lived secrets; short-lived credential issuance and actual relay tests remain outstanding. Do not put provider API secrets in public env.
