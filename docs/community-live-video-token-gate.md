# Community Live Video: secure token integration gate

## Implemented and deployed

- Supabase Edge Function `tc-livekit-room` is ACTIVE, version 4.
- The function uses pinned `@supabase/server@1.10.0` user-JWT verification and pins the expected Supabase Auth issuer.
- Authenticated identity is read from the normalized `ctx.userClaims.id` field. Do not use `ctx.userClaims.sub`; the raw JWT subject is `ctx.jwtClaims.sub`.
- The server issues room-scoped LiveKit tokens only to the host or a host-approved participant, after rechecking the room status, community restrictions, visibility/friendship and blocks.
- Token minting is rate-limited per user to 12 requests per 60 seconds using the shared database rate-limit RPC; rate-limit failure is fail-closed.
- Provider API credentials remain server-side. Tokens have a five-minute TTL, are not logged or stored, and grant only room join, publish and subscribe (data publishing disabled).
- The LiveKit room is capped at 10 participants. Host removal and room end call provider-side disconnect/token revocation when provider credentials are configured.
- The browser loads the pinned LiveKit client SDK on demand and provides camera/microphone controls, video tiles and leave controls.
- No video uploads, video messages, recording or replay are supported.

## Provider configuration still required

The function is deployed but cannot mint a token until all three secrets are added in Supabase Dashboard → Edge Functions → Secrets:

- `LIVEKIT_URL` (the LiveKit Cloud WebSocket URL, beginning with `wss://`)
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

Never place these values in GitHub, HTML, JavaScript, public database tables or chat. The API secret must remain server-side.

## Verification still required

No real authenticated invocation, provider token, camera/microphone connection, two-account session, host disconnect, Android Chrome session or network-recovery test has been recorded. The function's deployment status alone does not prove that the provider is configured or that a live session works.

After secrets are configured, test with two real accounts:

1. Host opens a scheduled room.
2. Member requests to join; host approves.
3. Both connect; verify local and remote audio/video tracks.
4. Host removes the member; verify provider-side disconnect and token revocation.
5. Host ends the room; verify all participants disconnect and the provider room closes.
6. Repeat on Android Chrome and test network interruption/recovery.

Do not enable public production use, merge to `main`, or change the live website until these tests pass and release approval is explicit.
