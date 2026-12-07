# Meetopia v3 — App Review acceptance and response
Status: NOT READY TO SUBMIT. Internal working response for the revised binary, not a defense of build 17. Owner must verify all bracketed statements before sending. Review based on v3 PR #37, refinement PR #39 and editorial PR #40; final reviewed binary and production SHA still TBD.

## Owner confirmations (2026-12-07)
- Support contact approved by the owner: ermias6822@gmail.com (matches the source default; deployed override and delivery/monitoring still require verification).
- Owner confirms Meetopia was originally developed using general-purpose frameworks and AI coding tools, not a commercial dating-app template.
- Owner confirms personal ownership of Meetopia's concept, brand and content. Exact Apple Developer account holder and any third-party asset rights still require verification.
- New violet video-camera artwork was generated with ChatGPT during the branding work and approved by the owner; derivatives are documented in BRAND-ASSETS.md. Do not infer exclusive rights or third-party clearance from generation alone.

## Nine answers (draft)
1. **Purpose.** Meetopia is an account-based 18+ conversation-first dating/social connection product. A member completes a Chemistry Passport (intent, conversation style, interests), picks Music & Memories, Weekend Adventures or Curious Minds, and is introduced to an available member with compatible intent and shared interests in the same theme. Both must accept the introduction before media pairing. The server controls four interactive rounds: The Spark, The Curveball, The Real Talk and The Bridge. Both independently contribute an activity/setting, can revise it, and must approve the same revision. Only mutual Vibes save a Connection and the approved shared adventure. Either can remove that artifact. It addresses the difficulty of moving from superficial browsing to a meaningful first conversation.
2. **Audience.** Adults 18+ interested in intentional dating or social connection, especially people who prefer shared experiences and conversation to swipe-first discovery. The age gate is self-attestation, NOT verified identity or age. The actual Passport options include friendship/open as well as dating/relationship. Do not claim narrower eligibility or demographic research not performed.
3. **Market gap.** The specific intended improvement is a structured, collaborative first encounter rather than a list of profiles or unstructured video calls. Consent precedes media; both contribute and approve the shared output, and neither is forced into a Connection. Themes are opt-in availability pools, not scheduled events. This combination is candidate differentiation, not proof no competitor has similar functionality. Demonstrate the complete flow on the actual iOS binary, including a revision invalidating both approvals. Do not claim proprietary matching accuracy or exclusive market position.
4. **Beta.** For the prior submission, [owner to provide actual beta dates, builds, tester counts, feedback and changes, or truthfully state none documented]. For v3, automated tests and staged synthetic account deletion are engineering QA, NOT user feedback. Hosted staging at f8b6ed24 reportedly returned 401/400/403/200 for signed-out/missing password/wrong password/correct password and 401 on subsequent sign-in. PR #37 CI passed at 29f1bc10. Revised iOS binary and physical-device beta feedback are not yet evidenced. Fill the beta log after real testers complete the final workflow, recording concrete changes and retest.
5. **Standalone.** Meetopia is intended as a standalone product. Its web and native clients are two interfaces to the same product, not separate App Store listings. [Owner: list all apps in the developer account, including unpublished/test apps where relevant; explain each relevant overlap.]
6. **Consolidation.** The intended scope is a dedicated account-based introductions, themed experiences, consent-based communication and relationship management service. [Compare actual other apps and document why equivalent functionality cannot reasonably be consolidated; disclose overlap if present. No blanket no-overlap assertion without inventory.]
7. **Own-account reuse.** React Native/Expo, React, Next.js, Socket.IO, WebRTC, Prisma and Postgres are general-purpose dependencies, not by themselves significant proprietary reuse. [Inventory other binaries/repositories; name each custom shared library, code module, icon, branding, media or content set and role; if none after audit, say so.]
8. **Third-party origin.** Repository audit in APP_REVIEW_426_CODE_PROVENANCE.md records non-fork/non-template metadata and first visible Meetopia-specific commit 81d038cd dated 2025-01-15, with generic Next scaffolding. Visible dependencies do not establish a commercial dating kit. General-purpose AI-assisted coding was used according to project history; PR #39 notes Cursor. The owner confirms independent development using general-purpose frameworks and AI coding tools, with no commercial template used. [Complete the external code, SDK, asset and content inventory and disclose any applicable licenses.] Custom features include server-side Passport matching, mutual introduction, synchronized Bridge revisions, signed mutual proof and saved shared creation. Inspect final EAS archive before certifying.
9. **Provider.** I personally own Meetopia's concept, branding and content. The revised violet video-camera artwork was created with AI assistance and approved by me. [Verify the exact Apple Developer account holder, any client or partner involvement, and rights to all third-party materials before submitting; disclose any third-party content provider if applicable.]

## Evidence anchors
- PR #37: https://github.com/BTheCoderr/MeetopiaAPP/pull/37
- PR #39: https://github.com/BTheCoderr/MeetopiaAPP/pull/39
- PR #40: https://github.com/BTheCoderr/MeetopiaAPP/pull/40
- server/consentIntroductions.js (theme validation, compatible Passport, explicit two-party acceptance)
- server/vibeRoomSessions.js and server/themeCatalog.js (four phases and exact-revision approvals)
- src/app/ and apps/mobile/app/ (public entry, onboarding, themes, room, connections and settings)
- src/app/api/auth/account/route.ts (transactional deletion); src/app/api/reports/route.ts (account-backed report validation); src/app/api/blocks/route.ts (revocation)
- design/tokens.json, src/app/globals.css, apps/mobile/src/theme/theme.ts (shared palette; platform-specific fonts)
- docs/APP_REVIEW_426_CODE_PROVENANCE.md and apps/mobile/assets/README.md (known asset origin limitations)
- Prior EAS build 1.0 (17) b783530 is not the candidate; do not submit it. Planned build 18 must be independently checked for number availability.

## Acceptance matrix
| Gate | Source status | Evidence required |
|---|---|---|
| No random/anonymous media entry | Theme and Passport/consent guards observed; legacy source not exhaustively inventoried | Full route, event and archive audit; negative direct/deep-link tests; no unauthenticated or theme-free first encounter |
| Central collaborative experience | Both clients implement home, themes and room | Native screen recording of all four rounds, dual revision approval and saved card |
| Visual quality | Shared token system and revised copy | Founder screenshots, accessibility, dynamic type, contrast, safe-area and tablet review |
| 4.2.6 | Visible history and manifests reviewed, no identified commercial kit | Owner's no-commercial-template and personal-ownership confirmations recorded; account-holder verification, rights/asset inventory, cross-app custom-code audit, archive inspection |
| 1.2 safety | Report/block/delete code observed, staged deletion passed per owner handoff | Durable report queue, operational human review, content filtering, escalation, support contact, block across active devices, report abuse controls; no random chat |
| Auth and media | CI on prior candidate; hosted staging deletion reported | Latest candidate CI, recovery email, persistent native session, two real devices on separate networks, TURN relay |
| Production | Restored Supabase, existing Netlify/Render, Vercel retired | Read-only migration/RLS/secret parity review, backup/export, approved migration/cutover/rollback, exact source and config |
| Store submission | Build 17 expired on EAS; newer artifact not verified | Apple session, actual listing/privacy labels/age rating, demo accounts, final archive and build, genuine beta feedback, final Q1–9 |

No production writes, signing changes, EAS build, payment, or App Review submission authorized by this document. Apple's current review guidance: https://developer.apple.com/app-store/review/guidelines/#4.3 and https://developer.apple.com/app-store/review/guidelines/#4.2.6 and https://developer.apple.com/app-store/review/guidelines/#1.2. Approval remains Apple's decision.
