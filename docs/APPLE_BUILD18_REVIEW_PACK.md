# Meetopia v3 build 18: App Review pack

**Status: preparation only. Not submittable.** Nothing here has been tested on a physical iPhone or in TestFlight.
No EAS build, production cutover, reviewer account or screenshot exists yet; each needs owner approval.
Companion docs: `APPLE_V3_REVIEW_ACCEPTANCE.md` (nine answers), `APPLE_V3_BETA_AND_CAPTURE.md` (beta and feedback log), `MEETOPIA_STAGING_TWO_DEVICE_QA.md` (full case matrix).

## 1. What is already verified (automated, synthetic accounts only)
Release branch `release/meetopia-v3-build18-candidate`, GitHub Actions "ephemeral full-stack staging smoke" (disposable Postgres 16, all 13 migrations, real Next.js and Socket.IO):

| Area | Automated evidence | Still needs a person on real devices |
|---|---|---|
| Two independent accounts | Two signed-in users, separate sessions and signed sockets | Yes |
| Consent before video | Shared theme, matching Passports, both must accept the introduction | Yes |
| Video call | Headless Chromium fake camera, two browser contexts; the log line `MEDIA RESULT` records whether both reached a connected `RTCPeerConnection` (evidence only, does not gate) | **Yes: native iOS camera/mic, Wi-Fi vs cellular, TURN relay** |
| Vibe Room | Spark → Curveball (hidden until both answer) → Real Talk → Bridge; revision and dual approval; identical saved creation | Yes |
| Chemistry Passport | Completion state served by the API | Yes |
| Mutual Vibe → Connection | Same signed proof on both sides; Connection saved | Yes |
| Messaging | Filtered message rejected (422) and not stored; normal message stored | Yes, plus after app restart |
| Moderation | Live and stored content filtering; admin review requires the token; restriction revokes active sockets; audited reinstatement | Operational human review |
| Reporting | Validation (401/400/404), persisted PENDING report, block revocation | Report email delivery (Brevo) |
| Account deletion | Signed-in deletion removes the account and every dependent row | Yes, in the iOS app |

## 2. Reviewer accounts (create only after cutover, with owner approval)
- **Two** accounts, because the core experience needs two consenting adults. Reviewers can't judge person-to-person video with one account, and Meetopia must not simulate a partner.
  - `App Review A`: `<owner-controlled address>` such as `bferrell2123+review-a@gmail.com`
  - `App Review B`: `bferrell2123+review-b@gmail.com`
- Create them in **production** through the normal sign-up after the v3 cutover, so they exercise the real backend. No direct database inserts.
- Complete 18+ confirmation and a Chemistry Passport on both, with compatible intent and overlapping interests, so they can be introduced in the same theme.
- Passwords: unique and long, kept in the owner's password manager, typed only into App Store Connect's sign-in information fields. Never in this repo, chat or the Notes text.
- Before submission, sign into both on two devices and complete the full flow once (§5). Afterwards, remove any test Connections so the reviewer starts clean.
- Don't exempt these accounts from moderation or rate limits.

## 3. App Review Notes (draft, fill in the brackets after the device test)
> Meetopia is a consent-first, 18+ conversation app. Two members who chose the same themed session and have compatible Chemistry Passports get an introduction; **video starts only after both accept**. The call is a guided Vibe Room (The Spark, The Curveball, The Real Talk, The Bridge) in which both people build and approve a shared plan. A lasting Connection is created only if both send a Vibe.
>
> **To test with two participants:** sign in as App Review A on this device and as App Review B on a second iPhone, or on the web at https://meetopia-live.netlify.app in a desktop browser. Both choose **Music & Memories**, then accept the introduction. Credentials are in the Sign-In Information fields.
>
> Safety: report and block are on every call and conversation screen; Settings → Account → Delete account removes the account and its data. Support: [support address]. Moderation: reports are reviewed by [who] within [period].
>
> Build [18], commit [sha]; tested on [devices/iOS versions] on [date].

The answers to Apple's nine 4.3/4.2.6 questions belong in the reply to the review message (see `APPLE_V3_REVIEW_ACCEPTANCE.md`), not in these Notes.

## 4. Screenshots (capture from the real build 18 only)
- Requirements are set in App Store Connect; check them there on the day. Apple's current specification asks for at least one iPhone set (Dynamic Island, medium display) and, **because `supportsTablet: true`**, at least one **iPad 13-inch** set. Either verify the iPad layout or turn off tablet support before building.
- Capture on device or simulator from build 18 with the two reviewer accounts. No invented people, no edited UI.
- Suggested set: (1) home with Passport, (2) theme choice, (3) introduction before video ("Both agree before video"), (4) Vibe Room round, (5) The Bridge with dual approval, (6) saved Connection with the shared plan. Reviewer evidence, not for the listing: report/block and account deletion.
- The CI web screenshots (`meetopia-web-review-screenshots` artifact) show the web build only and must not be uploaded as iOS screenshots.

## 5. Physical-device checklist (record every row; blank = untested)
Record for each run: date, build number, commit, device model, iOS version, network, tester alias, pass/fail and notes.

| # | Case | Expected |
|---|---|---|
| D1 | Fresh install, sign up, 18+ confirmation | Account created; under-18 cannot continue |
| D2 | Kill app, reopen | Still signed in |
| D3 | Camera/mic permission denied, then allowed in Settings | Clear message; recovers without reinstall |
| D4 | Passport complete on both | Both eligible for the same theme |
| D5 | A declines the introduction | No camera on either side; B returns to waiting |
| D6 | Both accept: A on Wi-Fi, B on **cellular** | Two-way audio and video within about 10 s (TURN relay path) |
| D7 | Swap networks and repeat D6 | Same |
| D8 | iPhone ↔ web browser call | Same |
| D9 | Spark, Curveball (hidden until both answer), Real Talk | Rounds stay in sync on both devices |
| D10 | Bridge: both contribute, A revises, both approve | Revision clears earlier approvals; final plan identical |
| D11 | One Vibe only | No Connection |
| D12 | Mutual Vibe | Connection and shared plan saved on both |
| D13 | Message, then restart the app | Message persists; blocked words rejected |
| D14 | Lock the phone / background mid-call, return | Recovers or ends cleanly; no frozen camera |
| D15 | Leave mid-call | Peer is told; camera light goes off |
| D16 | Report B from the call | Confirmation; report reaches the queue and email |
| D17 | Block B | B can't reach A again, including on B's other device |
| D18 | Forgot password (§6) | Email arrives (check spam); link works once; expires after 30 min |
| D19 | Sign out, sign in | Works |
| D20 | Delete account | Signed out; signing in again fails; Connections gone |
| D21 | Signaling server idle more than 15 min, then match | First match still works (keep-alive) |

Any failure in D5, D6, D10–D12, D16–D20 stops submission.

## 6. Password recovery via Brevo
Production runs the old reset code (Resend) until the cutover, so the Brevo path can only be proven end to end after it. Order:
1. **Now, without the app:** in Brevo → Transactional → Logs, or with a one-off API call from the owner's Mac (key typed at a hidden prompt), send a test message to the owner inbox and confirm a `messageId` comes back and the email arrives.
2. **After the cutover:** request a reset at https://meetopia-live.netlify.app/auth/forgot-password for a reviewer account. Confirm the email arrives (check spam/junk), the link opens `/auth/reset-password`, the new password works, the link can't be reused, and Brevo's log shows Delivered.
3. **Known deliverability limit:** the sender is a free `@gmail.com` address. Brevo can't authenticate free-mail domains and rewrites the sender to a Brevo-owned address, so resets are more likely to land in spam. The in-app spam/junk hint covers this for launch. The real fix is a domain Meetopia owns, authenticated in Brevo (DKIM/DMARC). That costs money, so it needs owner approval.
