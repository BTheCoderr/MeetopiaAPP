# Meetopia design parity

Shared source: `design/tokens.json`. The website reads it through Tailwind and CSS variables. The iOS app reads the same file from `apps/mobile/src/theme/theme.ts`.

Display type is Fraunces on the web and Georgia on iOS, so the native app does not ship a second copy of the webfont. UI text is Outfit on the web and the system sans on iOS.

| Experience | Web | iOS | Shared |
|---|---|---|---|
| Public home | Editorial paper page, theme list, four steps | Signed-in home: same headline, sessions and connections | “Talk first. Vibe after.”, Chemistry Passport, Vibe Session, Connection |
| Registration and sign-in | Paper forms, 48px fields, brand button. “Meet” is brand violet `#5B34D6` on paper | Night screens use the lighter signal violet `#BAA7FF` for “Meet” | Same account API |
| Age confirmation | `/start` | Age gate | 18+ before introductions |
| Chemistry Passport | Night page, sentence-case steps | Same steps and limits | Intent, style, 2–5 interests |
| Vibe Sessions | Three real themes, no stock people | Same three themes | `music-memories`, `weekend-adventures`, `curious-minds` |
| Introduction | Consent sheet before video | Consent sheet before video | Both must accept |
| Live video, Spark Cards, Vibe Room | Existing call UI, quieter introduction and mutual-Vibe moment | Existing call UI, shared tokens | Signaling and consent unchanged |
| Connections, messages, notifications | Serif titles inside the shared navigation | Existing lists on the new night background | Same records, no invented activity |
| Profile, settings, blocked, deletion | Profile and blocked titles updated | Existing settings screens on the new tokens | Same account actions |
| Safety, report, block | Unchanged behavior, shared chrome | Unchanged behavior | Report and block still available |
| Empty, error, loading | Existing copy, paper or night background | Existing copy, night background | No fabricated users or counts |

The approved mark is the violet ribbon M with the camera. The iOS icon is the opaque 1024px artwork, the splash uses that symbol on night `#121018`, and the website favicon, PWA icons, and Apple touch icon come from the same artwork.

Still different on purpose: web marketing is a light paper page; the signed-in product and the native app stay on the night background. Web navigation is a top bar. iOS uses stack navigation and the home screen. The Cloudflare edge preview is a controlled test screen, not a replacement for the full call interface.
