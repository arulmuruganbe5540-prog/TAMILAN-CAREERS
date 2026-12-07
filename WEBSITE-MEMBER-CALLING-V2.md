# Website member-to-member internet calling — implementation notes

## Scope approved
- Website-to-website voice calls only; no PSTN/SIM calling and no companion APK.
- A normal phone-like screen: call, accept, reject, hang up, mute and speaker.
- Online/Offline member list while signed in.
- Registration stores a user's own mobile contact number with their account email. The number is private account contact data, not a caller ID or call-routing key.
- Calls route by the authenticated account's internal user UUID, not by a phone number or email typed into a dial pad.

## Work started on feature branch
Branch: `feature/website-member-calling-v2`

1. `job-seeker-auth.html`: registration now asks for a required personal mobile number and no longer asks users to invent a TAMILAN CAREERS Calling ID. The phone is retained in Supabase Auth user metadata and copied to `profiles.phone` after portal role setup/sign-in.
2. New migration `20261207190000_member_calling_by_user_id.sql`: adds a server-side call-room function that targets an internal user UUID, checks sign-in, self-calls, existing active calls and call-rate limits, and returns only the member display name and call-room details.

## Remaining implementation before production
- Add a private authenticated Realtime Presence channel and RLS authorization; track online sessions and show offline when the channel disconnects.
- Build a simple member list and phone-like call screen using Presence user IDs.
- Switch invitation signaling to the selected member's private inbox; retain WebRTC audio and existing accept/reject/hang-up lifecycle.
- Remove obsolete phone Calling ID / SIM Call UI from the new calling experience.
- Verify microphone permissions, two-account calls, call termination, reconnect/offline transitions, and mobile browser limitations.
- Apply the migration only after reviewing the complete branch and verifying the database function. Do not deploy until two-account tests pass.

## Privacy
- Never publish email addresses or mobile numbers in Presence payloads.
- Presence payload should contain only internal user UUID, display name, and a timestamp.
- Mobile numbers must not be exposed in the public member directory.
- A browser may suspend background tabs; presence is best-effort while the browser connection is alive. A closed browser should eventually appear offline.
