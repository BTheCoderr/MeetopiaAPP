# TURN relay setup (no paid purchase or production configuration performed)
Both clients now obtain short-lived TURN credentials through the authenticated adult-account API. ExpressTURN documents timestamp:dashboard-username-id and HMAC-SHA1 password generation: https://www.expressturn.com/webrtc-secret-key-examples .
Set TURN_URLS (comma-separated turn:/turns: addresses), TURN_ACCOUNT_USERNAME (dashboard TURN username), and TURN_SHARED_SECRET (shared-secret mode, NOT long-term static password) on the web API only. Do not use NEXT_PUBLIC_ or EXPO_PUBLIC_ variables. Use separate staging relay credentials; rotate old embedded static credentials after migration, including any previously distributed mobile binaries. Credentials expire in about two hours; reopen or restart the call if an idle screen outlives them. No credential is cached across accounts or logged by the app. If unconfigured/unavailable, direct STUN connectivity may still work but restricted-network reliability is not verified; this is a launch blocker.
Verify real iPhone-to-iPhone and web-to-iPhone calls on separate networks; inspect selected ICE candidate type without logging credentials. Confirm provider quotas and usage before enabling a live relay. Existing active relays may outlive account restriction until allocation expiry; signaling revocation closes honest clients, not a hostile P2P client. Do not purchase or enable paid relay service without approval.

## Free-plan fallback (current production choice)
ExpressTURN's free plan does not offer a shared secret, so shared-secret mode cannot be enabled without a paid upgrade. Until then, set on Netlify (server-only, never NEXT_PUBLIC_/EXPO_PUBLIC_):

- `TURN_URLS=turn:free.expressturn.com:3478,turn:free.expressturn.com:3478?transport=tcp`
- `TURN_STATIC_USERNAME` = the dashboard TURN username
- `TURN_STATIC_CREDENTIAL` = the dashboard TURN password

`/api/auth/turn` returns these only to signed-in, age-confirmed, unrestricted members. The credential is long-lived: anyone who extracts it from a session can use the relay quota until it is rotated with ExpressTURN's "Refresh Credentials". Watch usage in the ExpressTURN dashboard, and move to shared-secret mode (`TURN_SHARED_SECRET`, which takes precedence automatically) before broad launch. Remove the legacy `NEXT_PUBLIC_TURN_*` variables after the v3 cutover; v3 code does not read them.

## Direct Netlify cutover candidate
Set MEETOPIA_TURN_PROVIDER=cloudflare, CLOUDFLARE_TURN_USER_IDS to exactly two approved account IDs, and CLOUDFLARE_TURN_KEY_ID / CLOUDFLARE_TURN_KEY_API_TOKEN in server-side environment only. This opt-in replaces relay issuance for the pilot, not signaling. Legacy environment values remain available for rollback by removing the provider switch. No automatic fallback to legacy credentials in Cloudflare mode. Verify quota, rotate the partially exposed key, test physical-device relay connectivity before widening access. The existing Socket.IO signaling remains in place until Cloudflare implements equivalent Vibe Room and Connections behavior.
