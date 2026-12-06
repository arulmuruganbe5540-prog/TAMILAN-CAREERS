# Live Video Provider Decision — TAMILAN CAREERS Community

Decision date: 7 December 2026

## Selected pilot provider: LiveKit Cloud Build (free)

LiveKit Cloud is the selected pilot provider because its server SDK supports Deno, it provides a first-party browser/mobile SDK, built-in rooms and participant moderation, and a server-signed access-token model. This avoids implementing our own SFU signalling and participant discovery.

Official references:
- Pricing: https://livekit.com/pricing
- Free plan limits: https://docs.livekit.io/deploy/admin/quotas-and-limits/
- JavaScript server SDK: https://docs.livekit.io/reference/server-sdk-js/
- Participant management and removal: https://docs.livekit.io/intro/basics/rooms-participants-tracks/participants/
- Token grants: https://docs.livekit.io/frontends/reference/tokens-grants/

### Free Build plan limits to plan around

- $0/month, no credit card required on the pricing page.
- 5,000 WebRTC participant-minutes per month.
- 100 concurrent participants.
- 50 GB downstream transfer per month.
- Free-plan included allowances are hard caps: new operations fail after an allowance is exhausted instead of incurring automatic overage charges.
- The allowance is shared across the account's free projects and resets monthly; unused amounts do not roll over.

These are provider-published limits, not a guarantee of uninterrupted service. Re-check the dashboard and official pricing before public launch.

## Alternatives reviewed

| Provider | Published free allowance / price | Fit |
|---|---|---|
| Cloudflare Realtime SFU | First 1,000 GB egress free; then $0.05/GB | Potentially lowest bandwidth cost, but low-level SFU API: our backend must own room membership, signalling, track discovery and authorization. |
| Daily Video | First 10,000 participant-minutes free; then published video/audio rate is $0.004 per participant-minute | Easiest managed video alternative; after free minutes usage is pay-as-you-go, so spend controls need attention. |
| Jitsi self-hosted | Open-source software; server compute, bandwidth, TURN and operations are paid separately | No licence fee, but not zero-cost hosting. Jitsi's own handbook suggests 4 GB RAM for small meetings and 8 GB for general planning; real capacity depends on workload. |

Sources:
- Cloudflare pricing: https://developers.cloudflare.com/realtime/sfu/pricing/
- Cloudflare connection API: https://developers.cloudflare.com/realtime/sfu/api/
- Daily pricing: https://www.daily.co/pricing/video-sdk/
- Jitsi self-hosting: https://jitsi.github.io/handbook/docs/devops-guide/
- Jitsi resource requirements: https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-requirements/

## Code prepared in this branch

- `supabase/functions/tc-livekit-room/index.ts` creates a short-lived, five-minute LiveKit token only for the host or an approved participant, after re-checking session status, current community restrictions, friend-only visibility and blocks.
- Participant identity is the opaque Supabase user UUID; email, phone and real names are not put into LiveKit identity.
- Token grants permit audio/video publish and subscribe, but do not grant room administration or data-channel publishing.
- Each room is capped at 10 concurrent participants by the server-side room creation request.
- Host removal calls LiveKit's participant-removal API with an explicit token revocation cutoff, then marks the database participant as removed.
- Host End Room removes every connected participant with an explicit token revocation cutoff, deletes the provider room, and closes the database room; pending/approved participant records are closed.
- `messages.html` routes host removal through the server-side function; a database-only status update is not treated as a real disconnect.
- User JWT verification is performed by pinned `@supabase/server@1.10.0` JWKS middleware (`auth: user`). Supabase platform `verify_jwt = false` is intentional for compatibility with the new publishable/secret API-key model; the handler still requires a verified user claim.

## Secrets required before enabling video tokens

Set these only in Supabase Dashboard → Edge Functions → Secrets:

- `LIVEKIT_URL` — LiveKit Cloud WebSocket URL (wss://...)
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

Never commit these values, put them in HTML/JavaScript, or paste them into chat. The API secret must remain server-side.

## Not yet active

- The Edge Function is deployed to Supabase as version 2. LiveKit credentials have not yet been configured.
- The Community UI now loads the pinned LiveKit browser SDK on demand, requests a server-issued token, and exposes camera/microphone/leave controls to the host and approved participants. This remains inactive until provider secrets are configured.
- No real camera/microphone session has been verified. Recording, replay and public broadcast remain disabled.
- The host-removal UI uses the deployed Edge Function; provider-side disconnect/revocation becomes effective after LiveKit credentials are configured.
- Before launch: test two real accounts, token expiry/revocation, participant removal, Android Chrome, network recovery, and the provider's monthly hard caps.


## Supabase Edge Function deployment

- `tc-livekit-room` is deployed as an authenticated Edge Function (version 2).
- The handler uses pinned `@supabase/server@1.10.0` with `auth: user`; its JWKS validation protects the request while the admin client stays server-side. Supabase platform JWT verification is disabled for this function to support the current publishable/secret key model.
- Room closure and participant removal remain available before provider credentials are configured. Token issuance fails closed with HTTP 503 until all three LiveKit secrets are present.
- Required Edge Function secrets: `LIVEKIT_URL` (WSS endpoint), `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`. Do not store them in the repository or send them in chat.
