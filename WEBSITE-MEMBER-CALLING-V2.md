# Website member-to-member internet calling

## Agreed behavior
- Website-to-website voice calls only. No SIM/PSTN calls and no companion APK.
- Phone-like call controls: call, accept, reject, hang up and mute.
- Signed-in members see other signed-in members as Online; disconnected members disappear from Presence and are treated as Offline.
- Registration stores the user's own mobile contact number in `profiles.phone`. It is private account contact data only; it is not a caller ID or a call-routing key.
- Calls route by the authenticated member UUID, not by phone number or email.

## Current branch work
Branch: `feature/website-member-calling-v2`

- `job-seeker-auth.html`: registration requires the user's personal mobile number and saves it to auth metadata, then to the signed-in user's own `profiles.phone` row after portal role setup. The obsolete separate Calling ID fields are removed.
- `free-calling.html`: simplified the signed-in page to the active-member Online/Offline directory, website voice-call controls, call history, ring toggle, and sign-out. Online status is derived from the authenticated Presence key, not user-supplied metadata. Calls target member UUIDs. Phone-number dialling, SIM calling, Calling ID, saved contacts, and payment UI were removed from this page. Registration mobile numbers remain private in `profiles.phone`.
- `supabase/migrations/20261207130000_member_calling_by_user_id.sql`: adds authenticated-only `tc_create_call_room_for_member(uuid)` and `tc_list_call_members()` RPCs, plus RLS policies that permit authenticated members to publish/listen to Presence only on `tc-online-members`. The directory RPC returns display names and UUIDs only—never phone numbers or email addresses.

## Not yet production-ready
- Migration exists on the feature branch only; it has not been applied to Supabase production.
- Draft PR is open for review; not merged or deployed.
- No automated workflow ran for the latest branch commits.
- Static JavaScript syntax parsing passes and all `$()` DOM references match existing element IDs. Two-account end-to-end calls, Presence join/leave, mic permission, call timeout/accept/reject/end, reconnect and mobile browser behavior remain untested.
- Existing TURN credentials are not configured, so direct STUN connectivity may fail on some networks.
- Background browser suspension can interrupt Realtime Presence and incoming-call delivery; keep the page open for reliable calls.

## Privacy
- Never publish email addresses or mobile numbers in Presence metadata.
- Presence metadata contains only internal user UUID and display name.
- The mobile contact number is saved only on the member's own profile row and is not used to route calls.
