# Meetopia

> **Release status:** this branch is the consent-first v3 release candidate. It has not yet been verified on physical iPhones or in a TestFlight beta. See [two-device QA](docs/MEETOPIA_STAGING_TWO_DEVICE_QA.md), [code provenance](docs/APP_REVIEW_426_CODE_PROVENANCE.md) and the [originality audit](docs/APPLE_DIFFERENTIATION_AUDIT_2026-11-17.md). Do not present this README as evidence of what a specific App Store binary contains.

<!-- repo-intro:start -->
**Project snapshot:** Meetopia is an adults-only video introduction product built around consent and doing something together. A Chemistry Passport and a themed Vibe Session lead to an introduction both people must accept; a Connection is saved only when both choose to Vibe.

**What it demonstrates:** Next.js · React Native / Expo · WebRTC · Socket.IO · Prisma/Postgres · Supabase-backed production data · mobile release tooling · real-time product security.
<!-- repo-intro:end -->

> **Talk first. Vibe after.**

**Web:** https://meetopia-live.netlify.app  
**Signaling:** https://meetopia-signaling-v2.onrender.com

<!-- portfolio-visuals:start -->
<p align="center">
  <img src="./apps/mobile/assets/icon.png" alt="Meetopia mobile app icon" width="150" />
</p>

<p align="center"><strong>Conversation first. Mutual Vibe second. Web + native mobile clients share the same real-time product model.</strong></p>
<!-- portfolio-visuals:end -->

Meetopia replaces the photo-first, swipe-first loop with a consent-first introduction and a shared activity. Two adults who chose the same **Vibe Session** and share an interest each accept an introduction, then meet in an interactive **Vibe Room** and build a small plan together before deciding whether to connect.

A saved **Connection** is created only when both people Vibe.

## Product flow

1. Create an account and confirm that you are 18 or older.
2. Build a **Chemistry Passport**: intent, conversation style and two to five interests from a fixed list.
3. Choose a themed **Vibe Session** (there is no open queue; the server refuses matching without one).
4. Receive an introduction to another adult who chose the same session, has a compatible intent and shares an interest. Each sees only the shared interests.
5. Video starts only after **both** accept. Either can decline privately.
6. In the **Vibe Room**, play the server-synchronised rounds: The Spark, The Curveball (private choice, joint reveal), Real Talk, then **The Bridge**, where each contributes to a shared plan and both approve the same version.
7. After the final round, either person may send a private **Vibe**. A **Connection**, with messaging and the shared creation, is saved only after a mutual Vibe.
8. Report, block or leave at any time.

## Why this project is technically interesting

Meetopia is not a static social UI. It coordinates identity, matchmaking, real-time signaling, peer-to-peer media, moderation, connection state, and cross-platform clients.

```mermaid
flowchart LR
    A[Web / mobile client] --> B[Meetopia web API]
    A --> C[Socket.IO signaling]
    C --> D[WebRTC peer connection]
    B --> E[Prisma + Postgres]
    B --> F[Auth / account state]
    E --> G[Vibes / connections / blocks / reports]
```

The product deliberately separates **media transport** from **product authority**:

- WebRTC carries peer-to-peer audio/video.
- Socket.IO coordinates signaling and live session events.
- Server-side application logic controls authenticated access to product data.
- Prisma/Postgres stores durable social state such as users, Vibes, Connections, blocks, and reports.
- A shared signaling-auth boundary prevents the real-time layer from becoming an unauthenticated side door.

## Core features

### Consent-first Vibe Rooms

- Chemistry Passport and themed Vibe Sessions
- session-scoped introductions that require both people to accept
- server-synchronised rounds and The Bridge co-creation
- WebRTC audio/video
- Socket.IO signaling
- in-call text chat
- typing/read-state support
- mute/camera controls
- front/rear camera switching
- fullscreen presentation
- Keep Exploring / Back to Base
- STUN/TURN fallback configuration

### Connection model

- one-sided Vibes remain private intent
- a saved Connection requires mutual Vibe
- existing connections persist beyond the call
- connection access is validated server-side

### Trust and safety

- 18+ confirmation
- block flow
- report flow
- authenticated real-time access
- production-only signaling secret boundary
- privacy, terms, community-guideline, and support surfaces
- App Store privacy/review documentation tracked in-repo

### Cross-platform delivery

This repository contains both:

- the **Next.js web product**
- an **Expo / React Native mobile client** under `apps/mobile`

The mobile client uses Expo Router, React Native WebRTC, Socket.IO, EAS configuration, native iOS project files, and App Store/TestFlight QA documentation.

## Tech stack

| Layer | Technology |
| --- | --- |
| Web | Next.js 16, React 19, Tailwind CSS |
| Mobile | Expo, React Native, Expo Router |
| Video | WebRTC / react-native-webrtc |
| Signaling | Socket.IO + Express |
| Data access | Prisma |
| Database | PostgreSQL / Supabase project |
| Auth/product state | production web API + database-backed identity |
| Web hosting | Netlify |
| Signaling hosting | Render |
| Mobile delivery | EAS / iOS build pipeline |

## Repository structure

```text
src/              Next.js web product
server/           Socket.IO signaling service
prisma/           schema + data layer
apps/mobile/      Expo / React Native mobile client
docs/             deployment, App Store, QA, privacy, security notes
public/           web assets
```

## Local development

Install the web dependencies:

```bash
npm install
```

Run the web app and signaling server together:

```bash
npm run dev
```

Or separately:

```bash
npm run dev:next
npm run dev:server
```

The local web app defaults to `http://localhost:3000`; the local signaling server defaults to `http://localhost:3003`.

Environment variables are documented in `.env.example` and `server/.env.example`.

### Mobile

```bash
cd apps/mobile
npm install
npm run ios
```

The native client requires a development build for WebRTC functionality.

## Production source of truth

- branch: `main`
- web: `meetopia-live` on Netlify
- signaling: `meetopia-signaling-v2` on Render
- mobile: `apps/mobile`
- database: dedicated Meetopia production project
- Vercel is not part of the production deployment path

Legacy explicit-room WebRTC experiments, public camera-test routes, component showcases, and abandoned Feed/Explore prototypes have been removed from the production path.

## Product principle

Meetopia is intentionally profile-light and conversation-heavy.

**The conversation is the profile.**
