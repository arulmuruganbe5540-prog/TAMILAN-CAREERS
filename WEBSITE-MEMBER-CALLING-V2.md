# Website member-to-member internet calling

## Agreed behavior
- Website-to-website internet voice calls only; no SIM/PSTN, phone dialler/keypad, Calling ID, payments/Premium, contacts, call history, or companion APK.
- Signed-in members see all active member profiles with Online/Offline status. Only online members have an enabled Call action.
- Incoming calls offer Answer and Reject. Active calls offer Mute/Unmute and End call.
- Registration mobile number is stored as private account contact information on the member's own profile. It is not used for call routing and is not returned by the member directory.
- Calls route by authenticated member UUID. The member directory RPC returns UUID and display name only.
- Online status uses authenticated Supabase Realtime Presence on the fixed topic `tc-online-members`.
- Call invitations and WebRTC signalling use private, participant-scoped Realtime channels.

## Current implementation
- Branch: `feature/website-member-calling-v3`
- Draft PR: https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/pull/96
- `free-calling.html`: online/offline member directory, UUID-based calls, Answer/Reject, Mute/Unmute and End call.
- `job-seeker-auth.html`: registration phone field is saved to the user's own `profiles.phone`; safe redirect allows `free-calling.html` after sign-in/registration.
- `supabase/migrations/20261207130000_member_calling_by_user_id.sql`: authenticated UUID call creation and member listing; authenticated Presence policies; legacy email/phone call RPCs revoked; call-history RPC removed.

## Validation and release status
- Latest previously validated commit: `8fe3641c406752b0ce49baa5693fe04a66fb72e2`.
- Website Regression Checks, Website Browser Smoke Checks, and Job automation publication-gate tests passed on that commit.
- The current follow-up changes require fresh CI before merge.
- Migration remains branch-only and has not been applied to production.
- PR remains draft and has not been merged or deployed.
- Two-account voice calls, microphone permissions, online/offline transitions, call accept/reject/end, and mobile browser behavior still require live end-to-end testing.

## Limitations
- Keep the calling page open to receive calls. Mobile browser background suspension can pause Presence and incoming-call delivery.
- TURN credentials are not configured. STUN fallback may fail on restrictive networks.
- Both members need an active signed-in account, internet access, a supported browser, and microphone permission.
- This feature is not an emergency calling service.

## Privacy
- Do not publish email addresses or mobile numbers in Presence metadata.
- Presence metadata contains only a display name; the authenticated UUID is the Presence key.
- The directory RPC returns only member UUIDs and display names.
- Mobile number is not a caller ID, a routing key, or a field displayed to other members.
