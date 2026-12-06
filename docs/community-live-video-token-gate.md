# Community Live Video: secure token integration gate

## Current verified capabilities

- Live rooms currently store scheduling and moderation metadata in Supabase.
- Authenticated members can request participation; the host can approve or decline.
- Hosts can list approved participants and remove an approved participant.
- Members can cancel a pending request or leave an approved session.
- No camera stream, SFU connection, room token, recording, or replay is currently active.

## Why no room token is minted yet

A browser must never receive a video provider's API secret. A usable room token must be signed server-side with credentials belonging to a selected WebRTC SFU / managed video provider. No provider account, endpoint, or server-side signing secret is configured for this project yet. Creating a random JWT or reusing a Supabase access token would not create a valid SFU authorization token and would be unsafe to present as working video.

## Required server-side token gate

After a provider is selected, implement a Supabase Edge Function that:

1. Requires a valid Supabase user access token and calls Auth to resolve the user.
2. Loads the room and current participant state using a server-side authorization path.
3. Allows only the room host or a participant with status `approved`.
4. Requires room status `live`; scheduled, ended, and cancelled rooms cannot mint tokens.
5. Rechecks active community restrictions and blocks at token issuance time.
6. Issues a provider-signed token for one room and one immutable user identity, with only the required publish/subscribe permissions.
7. Uses a short expiry (target 5 minutes for token acquisition); never logs or stores the raw token.
8. Returns only the token, provider connection URL, room identity, and expiry to that authenticated caller.
9. On host removal, calls the provider's participant-disconnect API; database status alone cannot forcibly disconnect an already-connected WebRTC peer.
10. Adds provider webhooks with signature verification to reconcile participant join/leave events.

## Provider configuration still required

- Selected provider and region.
- Server-side API key/secret stored only in Supabase Edge Function Secrets.
- Public connection URL / endpoint.
- A documented cost and free-tier review before enabling real sessions.
- TURN/SFU capacity and participant limits, plus abuse/rate limiting.

Do not place provider secrets in GitHub Pages, HTML, JavaScript, public Supabase tables, or chat. Do not enable camera/microphone until token issuance, participant disconnection, and two-account browser/Android tests pass.
