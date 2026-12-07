# Meetopia: mobile flagship, full web product
Both clients must use the same production account/API, database and signaling identity after approved cutover. Web is a full product, not a download-only landing page. No app-store download CTA until a real public listing is available.

## Required acceptance matrix (not results)
Run on isolated staging with two consenting adult test accounts and the same reviewed commit. Record exact devices, browser/OS, commit, deploy and observed result.
- Web ↔ web: desktop Chrome and mobile Safari; also test supported Firefox/Safari desktop where available.
- Native ↔ native: two physical iPhones, Wi-Fi and cellular.
- Native ↔ web: repeat in both caller directions; one device on a separate network. Confirm TURN relay with non-secret diagnostics.
- For every pairing: register/login, adult confirmation, Passport, same theme, mutual acceptance before peer media, four rounds, Bridge revision resets approval, mutual Vibe, saved Connection and messages, reconnect, report, block and leave. Verify blocked peers cannot recontact and deletion invalidates login. Test permission refusal, signaling interruption, small viewports, and account state persistence across clients.
- Review guest landing and session selection, authenticated navigation, Alerts and Account, native menu safe-area, camera permissions, help modal scrolling, error/empty/loading states. Use actual screenshots, not mockups. Do not add fabricated member profiles.

No production deployment, EAS cloud build or App Store submission without explicit approval. No real-device result or user feedback is claimed by this checklist.
