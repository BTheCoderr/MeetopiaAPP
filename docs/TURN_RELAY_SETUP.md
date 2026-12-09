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
Set MEETOPIA_TURN_PROVIDER=cloudflare plus CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_KEY_API_TOKEN in server-side environment only. Set CLOUDFLARE_TURN_USER_IDS to `*` so every signed-in, age-confirmed, active account receives a 15-minute credential. A comma-separated pair of account IDs remains available for a restricted test. Issuance is rate-limited per account and for the whole site. This replaces relay issuance, not signaling: Socket.IO stays on Render. Removing MEETOPIA_TURN_PROVIDER returns to ExpressTURN. There is no automatic fallback while Cloudflare mode is on. Remove NEXT_PUBLIC_TURN_* and EXPO_PUBLIC_TURN_* before public launch, and rotate any relay key that was embedded in a client or printed in a log.
