# TAMILAN CAREERS Career Community — Isolated Launch Checklist

## Non-negotiable release boundary
- [ ] Keep all work on `feature/job-community-demo` until approved.
- [ ] Do not edit homepage, job pages, Apply routes, Contact page, global header/navigation, existing sitemap or production workflows for this feature.
- [ ] Do not merge to `main`, add a homepage link, or publish to production without explicit release approval.
- [ ] Keep the community under its own route/page and isolated styles/scripts.

## Product experience
- [ ] Guest home resembles a functioning member home, but exposes only genuinely public content.
- [ ] Guest actions that require identity prompt sign-in; no guest write actions.
- [x] Community guest sign-in and Create Account actions open the real job-seeker authentication forms; the requested Community route is restored after successful authentication.
- [x] Login, registration and confirmation-resend handlers recover from network errors and re-enable their controls; real-account signup, email confirmation and login E2E remain pending.
- [ ] Member home shows personalized feed, groups, messages, friend/follow activity and notifications.
- [ ] Profile privacy enforced server-side: public / members / friends / private.
- [ ] Posts: text/photo, edit/delete, reactions, comments/replies, visibility.\n- [x] Wire feed Like / Unlike, Comment, one-level Reply and comment reporting to the existing Supabase tables; guest actions show the sign-in gate.\n- [ ] Run authenticated end-to-end Like / Comment / Reply tests with real member accounts.
- [x] Share published Government, Indian Private and International jobs into the Community Feed as structured job cards; server-side RPC validates the published source job and creates the post.
- [ ] Groups: public/private, join/leave, requests, owner/admin/moderator roles, bans.
- [ ] Friends/following, block/mute, message permissions and privacy settings.
- [x] Implement one-to-one real-time text chat with unread counts and read receipts; message expiry is visibility-based.
- [x] Implement authenticated audio-only WebM/Opus voice notes with a 60-second / 5 MB limit, preview-before-send, private storage, server-side WebM audio-track validation, participant-only signed playback and 30-minute visibility expiry.
- [x] Pass guest/mobile browser smoke checks for voice-note sign-in gate, audio-only record/stop, preview and cancel controls in GitHub Actions (mock microphone stream).
- [ ] Verify real microphone capture, authenticated two-member send/playback and 30-minute expiry on Android Chrome.
- [x] Configure a Vault-token-protected Edge Function and active pg_cron job every 5 minutes; manual authorized run returned HTTP 200, and missing-token request returned HTTP 401.
- [ ] Verify actual expired voice-object deletion using a real uploaded voice note; the current manual run had no expired voice objects to delete.
- [x] Add per-conversation unread message counts, member last-read timestamps and Seen receipts; unread counts refresh from Realtime message events.
- [x] Add Community notification bell combining unread account notifications, pending friend requests and unread chats; system alerts can be marked read.
- [x] Add authenticated Community Settings UI backed by `tc_chat_settings` for push/email preferences, profile visibility, online/last-seen display, photo/search visibility, friend requests, direct-message permissions, group invites and unknown-member muting; guest access is gated and RLS remains user-scoped.
- [x] Add root PWA Service Worker push display/click handlers and a private `tc_push_subscriptions` table with owner-only RLS.
- [x] Add a private service-role-only push queue and notification trigger; enqueue only when the member opted in, has a registered device, and is not community-restricted. Queue stores no notification text or personal content; actual dispatch remains disabled until sender/VAPID setup.
- [ ] Enable per-device browser subscription only after a real matching VAPID key pair is securely configured; the previous placeholder key has been removed and the UI now blocks registration safely.
- [x] Deploy the signed-HMAC `tc-push-dispatch` Edge Function; it processes a bounded private queue, re-checks opt-in/restrictions, sends generic alerts only, removes stale 404/410 endpoints, applies bounded retries and recovers abandoned processing claims after 15 minutes.
- [ ] Configure and verify matching VAPID public/private keys in Supabase Edge Function Secrets, then schedule the dispatcher and verify delivery on Android Chrome with real accounts.
- [ ] Activate actual browser push and email delivery services, then verify saved preferences and two-member notification delivery with real accounts.
- [x] Add public live-session metadata discovery: guests can read only public scheduled/live room listings; authenticated members can also discover public rooms while member/friends/private visibility remains RLS-controlled. Guest column grants expose only room id, title, topic, status, visibility and created time — not host IDs or private columns.
- [x] Host live-room controls: only the room owner sees Open / End / Cancel actions; status updates are owner-scoped by RLS and the UI explicitly says opening a room does not connect camera streaming.
- [x] Add private live-session participant records with owner/host-only visibility, restricted-member checks and no direct client write privileges.
- [x] Add authenticated join-request RPCs: public/member/friends visibility checks, block checks, host-only approve/decline, and participant cancel/leave controls.
- [x] Add host request review UI with display names; guests can browse public session metadata but must sign in to request participation.
- [x] Host can view the approved participant list and remove an approved member; members can cancel or leave through guarded RPCs.
- [x] Compare provider pricing and select LiveKit Cloud Build as the $0 pilot target; document Cloudflare Realtime SFU, Daily Video and self-hosted Jitsi alternatives in `docs/community-live-video-provider-decision.md`.
- [x] Deploy authenticated LiveKit Edge Function v2 using pinned `@supabase/server@1.10.0` JWKS verification, server-only admin context, five-minute host/approved-member tokens, restriction/block checks, 10-member room cap, and provider-side participant removal/end. LiveKit provider secrets are still not configured.
- [x] Fix LiveKit auth identity mapping to use normalized `ctx.userClaims.id` (not `ctx.userClaims.sub`) and pin the expected Supabase Auth issuer; redeploy Edge Function v3.
- [x] Add fail-closed per-user LiveKit token rate limiting (12 requests / 60 seconds); deploy Edge Function v4 and add a browser regression assertion.
- [x] Route Host End Room through the provider API: disconnect every connected participant, revoke their tokens, delete the LiveKit room and close active participant records.
- [ ] Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in Supabase Edge Function Secrets; then verify token issuance/revocation with two real accounts.
- [x] Add on-demand pinned LiveKit browser SDK loading, host/approved-member Connect Video controls, video tiles, microphone/camera toggles and Leave Video UI; token issuance remains server-gated.
- [x] Deploy the authenticated LiveKit Edge Function v2; [ ] configure provider secrets and verify real camera/microphone, host disconnect/token revocation, Android Chrome and network recovery. No real session has been verified yet.

- [ ] Complete real two-account join/approve/leave tests and verify participant access on Android Chrome.

- [ ] Verify real WebRTC/SFU broadcast with configured LiveKit secrets, two authenticated accounts, host disconnect/token revocation and Android Chrome; no recording/replay.
- [ ] No video file uploads or video messages; only verified image uploads.
- [ ] No ads in chat, groups, profiles, voice or community-generated content surfaces.

## Security and abuse prevention
- [ ] Audit every exposed table for RLS, SELECT/INSERT/UPDATE/DELETE and ownership constraints.
- [ ] Audit RPC/functions for privilege escalation and safe search_path; avoid public SECURITY DEFINER.
- [ ] Check block rules in both directions for messages, friend/follow actions and group interactions.
- [ ] Verify group membership and visibility for posts, media and realtime channels.
- [ ] Enforce server-side rate limits for posts, comments, messages, joins, invites, reports and uploads.
- [ ] Validate file signatures (not only MIME metadata), extensions, dimensions and size; scan files.
- [ ] Use private buckets and short-lived signed URLs; ensure paths cannot cross user ownership.
- [ ] Protect against spam, scams, impersonation, malicious links, account enumeration and XSS.
- [x] Add report controls for community posts, member profiles and groups; route reports into the moderation case queue with audit events.
- [x] Add server-side report rate limiting (5 reports per 10 minutes per member) and scan rate limiting (10 scans per minute per member).
- [x] Add community-only suspension enforcement to community tables and community photo storage policies; preserve separate job-seeker account access.
- [x] Add appeal submission and Super Admin review endpoints; permanent community bans require an authorised human decision.
- [x] Enable guest read-only access to explicitly public posts, public group listings and public profiles through dedicated anon RLS policies; private/member/friends-only content remains restricted.
- [x] Add a post visibility selector (Public, Members, Friends, Only me) and public-group join action with a server-side restriction check.
- [x] Add a live member-discovery directory backed by `tc_chat_profiles`; display only profiles allowed by server-side visibility rules.
- [x] Add a public/member profile preview from member discovery; profile reads rely on `tc_chat_profiles` RLS and private profiles remain inaccessible to other members.
- [x] Add authenticated My Community Profile editing for display name, career bio, visibility, member-discovery toggle, follow permission, and private avatar/cover photo uploads (5 MB image-only client checks).
- [x] Add Friend Requests UI: send from member discovery, view incoming/outgoing requests, accept/decline incoming requests, cancel outgoing requests, and remove accepted friends; backend relies on participant RLS, block checks, and status-only update privileges.
- [x] Connect one-to-one text chat to private Supabase threads: accepted friends only, participant-only RLS, blocked/restricted account checks, one direct thread per pair, 1-hour expiry metadata, and Realtime message inserts. Direct-thread read/send access is also revoked by RLS when the friendship is removed or either member blocks the other.
- [x] Add database-backed Follow / Unfollow actions with self-follow prevention, block checks, visibility checks and `allow_profile_follow` enforcement.
- [x] Run Community guest mobile browser smoke checks in GitHub Actions: public feed and group rendering, guest login gates for post/group/live/report actions, photo-only picker, mobile overflow, Super Admin/appeal login guards and policy sections.
- [ ] Complete authenticated browser end-to-end tests for job sharing from all three job-detail pages, Follow / Unfollow, member reporting, group reporting, auto-scan, suspension, appeal and restoration.
- [ ] Implement message report controls when message UI is connected.\n- [x] Add comment report controls to the feed; authenticated reporting / scanner E2E remains pending.
- [ ] Implement moderator roles, report queues, action history, appeal flow and evidence access controls.
- [ ] Test guest/anonymous access cannot read private member data or write content.

## Legal and governance — India
- [ ] Obtain Indian legal review of IT Act, IT Rules 2021 as amended, DPDP Act 2023 and DPDP Rules 2025 commencement schedule, consumer/e-commerce implications where relevant, copyright, defamation, cybercrime and child-safety requirements.
- [ ] Confirm whether the service qualifies as an intermediary/social media intermediary and whether any significant-intermediary threshold applies; do not assume classification.
- [ ] Publish final Terms, Privacy Notice, Community Rules and Grievance Redressal details in required languages and accessible locations.
- [ ] Appoint and publish the real Grievance Officer and monitored contact details; never invent a name/contact.
- [ ] Implement complaint intake, unique ticket, acknowledgement and statutory resolution timelines, urgent takedown workflow and escalation.
- [ ] Decide minimum age and implement legally compliant age/child protections before allowing registration.
- [ ] Implement clear notice/consent, purpose limitation, data minimisation, user rights, deletion/withdrawal and breach response as applicable.
- [ ] Publish processors/service providers, cross-border processing details if any, retention periods and backup deletion schedule.
- [ ] Do not claim legal compliance until counsel reviews actual operation and documents.

## Reliability and production safety
- [ ] Test on Android Chrome, desktop Chrome/Firefox and small-screen layouts.
- [ ] Test sign-up, login, logout, session expiry and existing website authentication integration.
- [ ] Test all roles and negative authorization cases with separate test accounts.
- [ ] Test upload/download, expiry cleanup, realtime disconnect/reconnect and abuse scenarios.
- [ ] Check performance, accessibility, error handling, monitoring, backups and restore.
- [ ] Verify existing job website routes and critical workflows remain unchanged.
- [ ] Release only after isolated staging tests and explicit approval.
