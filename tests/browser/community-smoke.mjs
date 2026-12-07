import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript" };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const relative = pathname === "/" ? "messages.html" : pathname.replace(/^\/+/, "");
    const file = resolve(root, relative);
    if (file !== root && !file.startsWith(root + sep)) throw new Error("Path traversal blocked");
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});

const voiceCleanupSource = await readFile(resolve(root, "supabase/functions/tc-chat-voice-cleanup/index.ts"), "utf8");
const supabaseConfig = await readFile(resolve(root, "supabase/config.toml"), "utf8");
const voiceCleanupMigration = await readFile(resolve(root, "supabase/migrations/20261206183000_community_voice_expiry_cleanup.sql"), "utf8");
assert.ok(voiceCleanupSource.includes('x-cleanup-token') && voiceCleanupSource.includes('tc_voice_cleanup_authorized'), "Scheduled cleanup must validate the Vault-backed token");
assert.ok(voiceCleanupSource.includes('storage.from("tc-community-voice").remove(paths)'), "Expired voice cleanup must remove private Storage objects");
assert.ok(voiceCleanupSource.indexOf('storage.from("tc-community-voice").remove(paths)') < voiceCleanupSource.indexOf('.delete()'), "Voice metadata must not be deleted before its file removal succeeds");
assert.ok(supabaseConfig.includes('[functions.tc-chat-voice-cleanup]') && supabaseConfig.includes('verify_jwt = false'), "Cleanup function must use its own high-entropy token authentication");
assert.ok(voiceCleanupMigration.includes("cron.schedule") && voiceCleanupMigration.includes("'*/5 * * * *'"), "Expired-message cleanup must run every five minutes through Supabase Cron");
const publicLiveMigration = await readFile(resolve(root, "supabase/migrations/20261207030000_community_public_live_sessions.sql"), "utf8");
const publicLiveColumnGrants = await readFile(resolve(root, "supabase/migrations/20261207031000_community_public_live_session_column_privileges.sql"), "utf8");
assert.ok(publicLiveMigration.includes("'public'::text") && publicLiveMigration.includes("to anon") && publicLiveMigration.includes("status in ('scheduled', 'live')"), "Guest live-room access must be limited to public scheduled/live metadata");
assert.ok(publicLiveColumnGrants.includes("revoke select on table public.tc_social_live_rooms from anon") && publicLiveColumnGrants.includes("grant select (id, title, topic, status, room_visibility, created_at)"), "Guests must not receive host IDs or other non-public live-room columns");
const communitySource = await readFile(resolve(root, "messages.html"), "utf8");
assert.ok(communitySource.includes('<option value="public">Public — anyone can view session details</option>') && communitySource.includes("tc-live-room-card"), "Hosts should be able to publish public live-session metadata and cards should be rendered safely");
assert.ok(communitySource.includes("loadLive(),loadMembers(),loadOwnProfile()"), "Guest homepage should load the public live-session directory");
assert.ok(communitySource.includes("data-live-action") && communitySource.includes(".eq('host_id',user().id)") && communitySource.includes("includes(nextStatus)"), "Live room state controls must be host-owned and restricted to allowed transitions");
assert.ok(communitySource.includes("Room opened. The host can now connect video."), "Opening a room must say video connection is a separate action and is not yet active");
const liveParticipantsMigration = await readFile(resolve(root, "supabase/migrations/20261207040000_community_live_room_participant_requests.sql"), "utf8");
assert.ok(liveParticipantsMigration.includes("tc_social_live_room_participants") && liveParticipantsMigration.includes("enable row level security"), "Live participant records must use an RLS-protected table");
assert.ok(liveParticipantsMigration.includes("tc_social_live_request_join") && liveParticipantsMigration.includes("tc_social_live_decide_request") && liveParticipantsMigration.includes("tc_social_live_list_requests"), "Live join requests and host decisions must use guarded RPCs");
assert.ok(liveParticipantsMigration.includes("private.tc_is_user_restricted") && liveParticipantsMigration.includes("tc_chat_blocks"), "Live participation must reject restricted or blocked members");
assert.ok(communitySource.includes("tc_social_live_request_join") && communitySource.includes("tc_social_live_decide_request") && communitySource.includes("tc_social_live_list_requests"), "Live UI must submit join requests and expose host approval / decline controls");
const liveManagementMigration = await readFile(resolve(root, "supabase/migrations/20261207042000_community_live_room_participant_management.sql"), "utf8");
assert.ok(liveManagementMigration.includes("tc_social_live_list_participants") && liveManagementMigration.includes("r.host_id=v_user"), "Only the host should be able to list approved participants");
assert.ok(communitySource.includes("tc_social_live_list_participants") && communitySource.includes("data-live-remove"), "Host UI must list and expose removal controls for approved participants");
const liveKitSource = await readFile(resolve(root, "supabase/functions/tc-livekit-room/index.ts"), "utf8");
const liveKitConfig = await readFile(resolve(root, "supabase/config.toml"), "utf8");
assert.ok(liveKitConfig.includes("[functions.tc-livekit-room]") && /verify_jwt = false/.test(liveKitConfig.slice(liveKitConfig.indexOf("[functions.tc-livekit-room]"))), "LiveKit endpoint must delegate JWT verification to Supabase JWKS middleware for new API keys");
assert.ok(liveKitSource.includes('npm:@supabase/server@1.10.0') && liveKitSource.includes('withSupabase({ auth: "user"') && liveKitSource.includes("ctx.supabaseAdmin"), "LiveKit Edge Function must use pinned Supabase server auth and admin context");
assert.ok(liveKitSource.includes("ctx.userClaims?.id") && !liveKitSource.includes("ctx.userClaims?.sub"), "LiveKit must use the normalized Supabase UserClaims.id field, not the raw JWT sub field");
assert.ok(liveKitSource.includes('p_scope: "community_livekit_token"') && liveKitSource.includes("p_limit: 12") && liveKitSource.includes("p_window_seconds: 60"), "LiveKit token issuance must use a bounded per-user rate limit");
assert.ok(liveKitSource.includes('issuer: "https://qkmljuuusfjowexvybvy.supabase.co/auth/v1"'), "LiveKit JWT verification must pin the expected Supabase Auth issuer");
assert.ok(liveKitSource.includes("new AccessToken") && liveKitSource.includes('ttl: "5m"'), "LiveKit join tokens must be server-signed and short-lived");
assert.ok(liveKitSource.includes('status", "approved"') && liveKitSource.includes('room.status !== "live"'), "Only approved participants can receive a token for an active room");
assert.ok(liveKitSource.includes('tc_chat_friend_requests') && liveKitSource.includes('room.room_visibility === "private"') && liveKitSource.includes('lte("starts_at", nowIso)'), "LiveKit token minting must re-check friend-only visibility and current restrictions");

assert.ok(liveKitSource.includes("revokeTokenTs: BigInt") && liveKitSource.includes("removeParticipant"), "Host removal must disconnect the LiveKit participant and revoke the token");
assert.ok(liveKitSource.includes('body.action === "end"') && liveKitSource.includes("roomService.deleteRoom") && liveKitSource.includes("listParticipants(roomName)"), "Ending a room must disconnect every connected participant and delete the provider room");
assert.ok(liveKitSource.includes('body.action === "token" && !providerConfigured') && liveKitSource.includes('if (roomService) {'), "Token issuance must fail closed without LiveKit secrets while room closure/removal remains available");
assert.ok(liveKitSource.indexOf("let body:") < liveKitSource.indexOf('if (body.action === "token" && !providerConfigured)'), "LiveKit action body must be parsed before provider configuration guards");


assert.ok(communitySource.includes("body:{action:'end',roomId,nextStatus:'ended'}"), "Host End Room UI must use the server-side LiveKit room termination endpoint");

assert.ok(liveKitSource.includes('replace(/^wss:\\/\\//i, "https://")'), "LiveKit server API calls must use HTTPS while browser clients receive the WSS URL");
assert.ok(liveKitSource.includes("maxParticipants: 10"), "LiveKit rooms must have a conservative pilot participant cap");

assert.ok(!liveKitSource.includes("roomAdmin: true"), "Participant tokens must not grant room administration");
assert.ok(communitySource.includes("db.functions.invoke('tc-livekit-room'"), "Host removal UI must use the provider-side disconnect endpoint");
assert.ok(communitySource.includes("livekit-client@2.26.2") && communitySource.includes("new LK.Room"), "LiveKit browser SDK must be pinned and loaded on demand");
assert.ok(communitySource.includes("Live video uses a secure LiveKit connection") && !communitySource.includes("still need a secure WebRTC/SFU streaming connection"), "Live Video UI must describe the implemented LiveKit integration, not the obsolete pre-provider state");
assert.ok(communitySource.includes("Live room · connect to watch"), "Live room cards must not claim the camera is disconnected before the user connects");
assert.ok(communitySource.includes("data-live-connect") && communitySource.includes("setMicrophoneEnabled") && communitySource.includes("setCameraEnabled"), "Approved live-session members must have real video and device controls");
assert.ok(communitySource.includes("tcLiveLeaveVideo") && communitySource.includes("no recording or replay"), "Live video must have an explicit leave control and no recording/replay UI");




assert.ok(communitySource.includes(".tc-setting-row") && communitySource.includes("scroll-margin-bottom:110px"), "Mobile settings controls should scroll clear of the fixed bottom navigation");
assert.ok(communitySource.includes('id="tcNotificationBell"') && communitySource.includes('id="tcNotificationPanel"'), "Community notification bell and panel should be present");
assert.ok(communitySource.includes('id="tcVoiceRecord"') && communitySource.includes('id="tcVoicePreview"') && communitySource.includes('id="tcVoiceSend"'), "Voice note record, preview and explicit send controls should exist");
assert.ok(communitySource.includes("getUserMedia({audio:") && communitySource.includes("video:false"), "Voice recording must request microphone audio only and never request camera video");
assert.ok(communitySource.includes("tc-chat-voice") && communitySource.includes("duration_seconds"), "Voice notes must use the authenticated server upload function");
assert.ok(communitySource.includes("5*1024*1024") && communitySource.includes("seconds>=60"), "Voice recording must enforce a 5 MB cap and 60-second recording limit");
assert.ok(communitySource.includes("tc-community-voice") && communitySource.includes("createSignedUrl(m.voice_object_path,300)"), "Voice notes must use private storage and short-lived signed playback URLs");
assert.ok(communitySource.includes("Voice notes are hidden after 30 minutes"), "Voice message visibility must expire after 30 minutes");
assert.ok(communitySource.includes("unreadCounts") && communitySource.includes("tc-chat-unread"), "Conversation list should render unread message counts");
assert.ok(communitySource.includes("last_read_at") && communitySource.includes("· Seen"), "Chat should store read state and show read receipts");
assert.ok(communitySource.includes("tc_notifications") && communitySource.includes("New chat message"), "Notification panel should combine account alerts and unread chats");
assert.ok(communitySource.includes("ensureInboxRealtime") && communitySource.includes("tc-inbox-"), "Unread chat alerts should refresh from realtime inbox events");
assert.ok(communitySource.includes("data-system-notification") && communitySource.includes("data-friend-request"), "System and friend notifications should have working actions");
assert.ok(communitySource.includes("tc_chat_members",) && communitySource.includes("event:'UPDATE'"), "Read receipts should refresh when the other member reads messages");
assert.ok(communitySource.includes("tc-friends-"), "Friend request realtime channel should be scoped to the signed-in member");
assert.ok(communitySource.includes("filter:'sender_id=eq.'+uid") && communitySource.includes("filter:'receiver_id=eq.'+uid"), "Friend request realtime must listen only to the current member's request edges");
assert.ok(communitySource.includes("உங்களுக்கு புதிய Friend Request வந்துள்ளது."), "Incoming friend requests should trigger an in-app notification");
assert.ok(communitySource.includes('id="tcSettingsPanel"') && communitySource.includes("tc_chat_settings"), "Community settings panel should load and save the user's private settings");
assert.ok(communitySource.includes("push_notifications") && communitySource.includes("email_notifications") && communitySource.includes("allow_friend_requests"), "Notification and contact preferences should be backed by tc_chat_settings");
assert.ok(communitySource.includes("Push delivery is not configured yet") && communitySource.includes("tcPushPublicKey") && communitySource.includes("if(!tcPushPublicKey)") && communitySource.includes("Email delivery also depends on its provider configuration"), "Settings must not claim push or email delivery is already active");
assert.ok(communitySource.includes('id="tcPushEnable"') && communitySource.includes('id="tcPushDisable"') && communitySource.includes("tc_push_subscriptions"), "Signed-in members should be able to register and remove a per-device push subscription");
assert.ok(communitySource.includes("Notification.requestPermission()") && communitySource.includes("userVisibleOnly:true") && communitySource.includes("navigator.serviceWorker.register('/service-worker.js'"), "Push subscription must request permission from a user action and use the existing root service worker");
const serviceWorkerSource = await readFile(resolve(root, "service-worker.js"), "utf8");
const pushMigration = await readFile(resolve(root, "supabase/migrations/20261207010000_community_push_subscriptions.sql"), "utf8");
assert.ok(serviceWorkerSource.includes('addEventListener("push"') && serviceWorkerSource.includes('addEventListener("notificationclick"'), "PWA worker should display push notifications and handle notification clicks");
assert.ok(serviceWorkerSource.includes("candidate.origin === self.location.origin"), "Push notification click targets must be restricted to the same origin");
assert.ok(pushMigration.includes("enable row level security") && pushMigration.includes("user_id = (select auth.uid())"), "Push subscription records must be private and scoped to their owner");
const pushQueueMigration = await readFile(resolve(root, "supabase/migrations/20261207020000_community_push_notification_queue.sql"), "utf8");
assert.ok(pushQueueMigration.includes("tc_push_notification_queue") && pushQueueMigration.includes("enable row level security") && pushQueueMigration.includes("revoke all on table public.tc_push_notification_queue from anon, authenticated"), "Push dispatch queue must remain private to the service role");
assert.ok(pushQueueMigration.includes("s.push_notifications") && pushQueueMigration.includes("private.tc_is_user_restricted") && pushQueueMigration.includes("on conflict (notification_id) do nothing"), "Push queue must respect opt-in, community restrictions and idempotency");
const pushDispatchSource = await readFile(resolve(root, "supabase/functions/tc-push-dispatch/index.ts"), "utf8");
assert.ok(pushDispatchSource.includes("tc_verify_job_source_scan_signature") && pushDispatchSource.includes("tc_push_notification_queue"), "Push dispatch must require signed scheduler authentication and use the private queue");
assert.ok(pushDispatchSource.includes("TC_VAPID_PUBLIC_KEY") && pushDispatchSource.includes("TC_VAPID_PRIVATE_KEY") && pushDispatchSource.includes("TC_VAPID_SUBJECT"), "Push sender must use server-side VAPID secrets");
assert.ok(pushDispatchSource.includes('15 * 60 * 1000') && pushDispatchSource.includes('Recovered an abandoned dispatch claim') && pushDispatchSource.includes('.eq("delivery_status", "processing")') && pushDispatchSource.includes('.lt("locked_at", staleLockBefore)'), "Push dispatcher must reclaim abandoned processing claims after a bounded stale-lock window");
assert.ok(pushDispatchSource.includes("push_notifications") && pushDispatchSource.includes("tc_user_restrictions") && pushDispatchSource.includes("temporary_suspension"), "Push sender must re-check recipient opt-in and active community restrictions");
assert.ok(pushDispatchSource.includes("response.status === 404 || response.status === 410") && pushDispatchSource.includes("Maximum delivery attempts reached"), "Push sender must remove stale endpoints and cap retries");
assert.ok(pushDispatchSource.includes("You have a new community notification") && !/data:\\s*\\{[^}]*notification\\.body/s.test(pushDispatchSource), "Push payload must use generic copy rather than private notification content");
assert.ok(!/create table[\\s\\S]*?tc_push_notification_queue[\\s\\S]*?\\b(title|body|email|phone)\\b/i.test(pushQueueMigration), "Push queue must not copy notification content or contact details");


const supabaseStub = `
window.supabase = {
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: (window.__communityAuthenticated || localStorage.getItem("community-auth-test") === "1") ? { user: { id: "member-1", user_metadata: { full_name: "Test Member" } } } : null }, error: null }),
      onAuthStateChange: (callback) => { window.__communityAuthCallbacks = window.__communityAuthCallbacks || []; window.__communityAuthCallbacks.push(callback); return { data: { subscription: { unsubscribe() {} } } }; }
    },
    from: (table) => {
      const rows = table === "tc_social_posts"
        ? [{ id: "post-1", author_id: "member-2", body: "Public career guidance test post", media_url: null, created_at: "2026-12-06T10:00:00Z", post_visibility: "public", job_share: { job_type: "government", title: "Public Recruitment Test", employer: "Test Department", location: "Tamil Nadu", qualification: "Degree", deadline: "2027-01-10T00:00:00Z", details_url: "https://tamilancareers.in/government-job-details.html?id=00000000-0000-0000-0000-000000000001", apply_url: "https://official.example/apply" } }]
        : table === "tc_chat_profiles"
          ? [{ user_id: "member-2", display_name: "Public Member", avatar_url: null, cover_url: null, bio: "Preparing for TNPSC exams", profile_visibility: "public", visible: true, allow_profile_follow: true, updated_at: "2026-12-06T10:00:00Z" }, { user_id: "member-3", display_name: "Friend Member", avatar_url: null, cover_url: null, bio: "Career guidance", profile_visibility: "public", visible: true, allow_profile_follow: true, updated_at: "2026-12-06T09:00:00Z" }]
          : table === "tc_chat_friend_requests"
          ? (window.__communityAuthenticated ? [{ id: "request-1", sender_id: "member-3", receiver_id: "member-1", status: "pending", created_at: "2026-12-06T10:00:00Z" }, { id: "friend-1", sender_id: "member-1", receiver_id: "member-2", status: "accepted", created_at: "2026-12-05T10:00:00Z" }] : [])
        : table === "tc_chat_members"
          ? (window.__communityAuthenticated ? [{ thread_id: "thread-1", user_id: "member-1" }, { thread_id: "thread-1", user_id: "member-2" }] : [])
        : table === "tc_chat_threads"
          ? (window.__communityAuthenticated ? [{ id: "thread-1", thread_type: "direct", title: null, created_at: "2026-12-06T09:30:00Z" }] : [])
        : table === "tc_chat_messages"
          ? []
        : table === "tc_social_groups"
            ? [{ id: "group-1", name: "Public TNPSC Group", description: "Public exam preparation group", category: "Exams", privacy: "public", created_by: "member-2" }]
        : table === "tc_social_live_rooms"
          ? (window.__communityAuthenticated
              ? [{ id: "live-1", host_id: "member-2", title: "TNPSC Group 4 Preparation", topic: "Exam preparation", status: "scheduled", room_visibility: "public", created_at: "2026-12-07T00:00:00Z" }, { id: "live-host-1", host_id: "member-1", title: "My Career Live", topic: "Interview preparation", status: "live", room_visibility: "members", created_at: "2026-12-07T00:01:00Z" }]
              : [{ id: "live-1", title: "TNPSC Group 4 Preparation", topic: "Exam preparation", status: "scheduled", room_visibility: "public", created_at: "2026-12-07T00:00:00Z" }])
        : table === "tc_social_live_room_participants"
          ? (window.__liveParticipantRows || [])
            : [];
      const query = new Proxy({}, {
        get: (_target, key) => {
          if (key === "then") return (resolve, reject) => Promise.resolve({ data: rows, error: null }).then(resolve, reject);
          if (key === "single" || key === "maybeSingle") return async () => ({ data: rows[0] || null, error: null });
          return () => query;
        }
      });
      return query;
    },
    rpc: async (name, args) => {
      if (name === "tc_chat_start_direct") return { data: "thread-1", error: null };
      if (name === "tc_social_live_request_join") { window.__liveParticipantRows = [{ room_id: args.p_room_id, status: "requested" }]; return { data: "requested", error: null }; }
      if (name === "tc_social_live_list_requests") return { data: args.p_room_id === "live-host-1" ? [{ participant_id: "pending-1", user_id: "member-3", display_name: "Waiting Member", requested_at: "2026-12-07T00:00:00Z" }] : [], error: null };
      if (name === "tc_social_live_decide_request") return { data: args.p_decision, error: null };
      if (name === "tc_social_live_list_participants") return { data: args.p_room_id === "live-host-1" ? [{ participant_id: "approved-1", user_id: "member-4", display_name: "Approved Member", approved_at: "2026-12-07T00:02:00Z" }] : [], error: null };
      if (name === "tc_social_live_remove_participant") return { data: true, error: null };
      if (name === "tc_social_live_leave") { window.__liveParticipantRows = []; return { data: true, error: null }; }
      return { data: null, error: null };
    },
    removeChannel: async () => {},
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    functions: { invoke: async (name, args) => name === "tc-livekit-room" ? ({ data: { ok: true, removed: true }, error: null }) : ({ data: null, error: null }) }
  })
};
`;

for (const [file, jobType] of [["government-job-details.html", "government"], ["private-job-details.html", "private"], ["international-job-details.html", "international"]]) {
  const source = await readFile(resolve(root, file), "utf8");
  assert.ok(source.includes('class="tc-community-share"'), file + " should expose Share to Community");
  assert.ok(source.includes("'" + jobType + "'"), file + " should use the correct server-validated job type");
  assert.ok(source.includes("tc_social_share_job"), file + " should call the protected share RPC");
}

let browser;
const serverErrors = [];
try {
  await new Promise((resolve) => server.listen(4174, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    window.__communityAuthenticated = location.search.includes("auth=1");
    window.__communityAlerts = [];
    window.alert = (message) => window.__communityAlerts.push(String(message));
    window.prompt = () => null;
    window.MediaRecorder = class {
      static isTypeSupported(type) { return String(type).startsWith("audio/webm"); }
      constructor(stream, options) { this.stream = stream; this.mimeType = options?.mimeType || "audio/webm"; this.state = "inactive"; }
      start() { this.state = "recording"; }
      stop() {
        if (this.state !== "recording") return;
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob([new Uint8Array(128)], { type: "audio/webm" }) });
        this.onstop?.();
      }
    };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
      getUserMedia: async constraints => {
        window.__voiceConstraints = constraints;
        return { getTracks: () => [{ stop() {} }], getAudioTracks: () => [{}], getVideoTracks: () => [] };
      }
    }});
  });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("http://127.0.0.1:4174/")) return route.continue();
    if (url.includes("@supabase/supabase-js")) {
      return route.fulfill({ status: 200, contentType: "application/javascript", body: supabaseStub });
    }
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => serverErrors.push(error.message));

  const load = async (path) => {
    const response = await page.goto("http://127.0.0.1:4174/" + path, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200, path + " should return HTTP 200");
    await page.locator("body").waitFor();
  };

  const previewSource = await readFile(resolve(root, "community-preview.html"), "utf8");
  const authPageSource = await readFile(resolve(root, "job-seeker-auth.html"), "utf8");
  assert.ok(previewSource.includes('href="job-seeker-auth.html?next=messages.html&amp;mode=login"') && previewSource.includes('href="job-seeker-auth.html?next=messages.html&amp;mode=register"'), "Community preview must offer real sign-in and create-account routes");
  assert.ok(!previewSource.includes("Demo preview only — authentication is not connected."), "Community preview must not leave authentication buttons as demo alerts");
  assert.ok(authPageSource.includes('id="loginForm"') && authPageSource.includes('id="registerForm"') && authPageSource.includes("signInWithPassword") && authPageSource.includes("auth.signUp"), "Community authentication must use the real account sign-in and registration forms");
  assert.ok(authPageSource.includes("params.get('next')==='messages.html'") && authPageSource.includes("location.href=destination"), "Successful Community authentication must return to the Community page using an allowlisted local route");
  assert.ok(authPageSource.includes("finally{busy=false;$('registerBtn').disabled=false}") && authPageSource.includes("finally{busy=false;$('loginBtn').disabled=false}"), "Login and registration controls must recover after network or server errors");
  assert.ok(authPageSource.includes("Sign in could not connect") && authPageSource.includes("Registration could not connect"), "Authentication failures should show a useful message instead of silently leaving the form stuck");
  await load("community-preview.html");
  await page.getByRole("button", { name: "Sign in / Join" }).click();
  assert.equal(await page.locator("#communityLoginLink").getAttribute("href"), "job-seeker-auth.html?next=messages.html&mode=login", "Sign in action should open the actual account login page");
  assert.equal(await page.locator("#communityRegisterLink").getAttribute("href"), "job-seeker-auth.html?next=messages.html&mode=register", "Create account action should open the actual registration form");
  await page.locator("#communityRegisterLink").click();
  assert.equal(new URL(page.url()).pathname, "/job-seeker-auth.html", "Create account should navigate to the account page");
  assert.equal(new URL(page.url()).searchParams.get("mode"), "register", "Create account should select registration mode");
  assert.equal(await page.locator("#registerForm").isVisible(), true, "Registration form should be visible from the Community join action");
  assert.equal(await page.locator("#loginForm").isVisible(), false, "Login form should be hidden when registration is requested");
  await page.locator("#loginTab").click();
  assert.equal(await page.locator("#loginForm").isVisible(), true, "Sign in form should be accessible from the account page");
  await load("messages.html");
  assert.ok((await page.title()).toLowerCase().includes("community"), "Community feed page should identify itself");
  for (const id of ["tcPostBody", "tcPostPhoto", "tcPublishPost", "tcGroupName", "tcCreateGroup", "tcLiveTitle", "tcCreateLive", "tcFeed", "tcGroups", "tcLiveRooms", "tcMemberDirectory"]) {
    assert.equal(await page.locator("#" + id).count(), 1, "Community guest page should include #" + id);
  }
  assert.ok((await page.locator("#tcPostPhoto").getAttribute("accept") || "").includes("image/jpeg"), "Photo picker should accept images");
  assert.ok(!(await page.locator("#tcPostPhoto").getAttribute("accept") || "").includes("video"), "Photo picker must not advertise video uploads");
  await page.waitForTimeout(1000);
  const guestFeedText = await page.locator("#tcFeed").innerText();
  assert.ok(guestFeedText.includes("Public career guidance test post"), "Guest public feed should render the public post. Feed: " + guestFeedText + "; page errors: " + serverErrors.join(" | "));
  await page.getByText("Public Recruitment Test").waitFor();
  assert.equal(await page.locator(".tc-job-share-card").count(), 1, "Community feed should render a job share card");
  assert.equal(await page.getByRole("link", { name: "Apply / Official Link ↗" }).getAttribute("href"), "https://official.example/apply", "Job card should preserve the official application link");
  await page.getByText("Public TNPSC Group").waitFor();
  await page.getByText("TNPSC Group 4 Preparation").waitFor();
  assert.ok((await page.locator(".tc-live-room-card").innerText()).includes("Public session"), "Public live session card should clearly label its visibility");
  assert.equal(await page.locator(".tc-live-room-card").count(), 1, "Guests should see public live-session metadata only");
  await page.getByText("Public Member", { exact: true }).waitFor();
  assert.equal(await page.locator(".tc-follow-toggle").count(), 2, "Guest should see Follow action for each public member profile");
  assert.equal(await page.locator(".tc-friend-send").count(), 2, "Guest should see Add friend action behind the login gate for public members");
  await page.locator(".tc-friend-send").first().click();
  await page.getByText("Friend request அனுப்ப Login செய்யவும்.").waitFor();
  await page.getByText("Sign in to view your private conversations.").waitFor();
  assert.equal(await page.getByText("Priya S").count(), 0, "Guest must not see fabricated sample conversations");
  assert.equal(await page.locator(".tc-profile-open").count(), 2, "Guest should be able to open public member profiles");
  await page.locator(".tc-profile-open").first().click();
  await page.locator("#tcProfileBio").getByText("Preparing for TNPSC exams").waitFor();
  assert.equal(await page.locator("#tcProfileModal").getAttribute("aria-hidden"), "false", "Public member profile dialog should open");
  await page.getByRole("button", { name: /Close/ }).click();
  assert.equal(await page.locator("#tcProfileModal").getAttribute("aria-hidden"), "true", "Profile dialog should close");
  assert.equal(await page.locator("#tcPostVisibility").inputValue(), "public", "New posts should default to public visibility with an explicit privacy selector");
  assert.equal(await page.locator("#tcOwnProfileFields").isVisible(), false, "Guest must not see authenticated profile editing controls");
  assert.equal(await page.locator("#tcVoiceRecord").isEnabled(), true, "Guests should see the voice-note action and receive a login gate");
  await page.locator("#tcVoiceRecord").click();
  await page.getByText("Voice message அனுப்ப Login / Register செய்யவும்.").waitFor();
  assert.equal(await page.locator("#tcVoiceSend").isHidden(), true, "Guests must not see a sendable voice-note draft");

  for (const [selector, label] of [
    ["#tcPublishPost", "Post"],
    ["#tcCreateGroup", "Create group"],
    ["#tcCreateLive", "Schedule live"],
    [".tc-join-group", "Join group"],
    [".tc-live-join", "Join live session"],
    [".tc-follow-toggle", "Follow member"],
    [".tc-report-post", "Report post"],
    [".tc-report-member", "Report member"],
    [".tc-report-group", "Report group"]
  ]) {
    await page.locator(selector).first().click();
    await page.locator("#toast").waitFor({ state: "visible" });
    assert.match(await page.locator("#toast").innerText(), /Login|Sign in/i, label + " action must require login for a guest");
  }

  const feedWidth = await page.evaluate(() => ({ body: document.body.scrollWidth, viewport: document.documentElement.clientWidth }));
  assert.ok(feedWidth.body <= feedWidth.viewport + 2, "Community page should not overflow horizontally on a 390px mobile viewport");

  await load("community-moderation.html");
  await page.getByText(/Sign in required/i).waitFor();
  await page.getByText(/Please sign in through Super Admin login/i).waitFor();

  await load("community-appeal.html");
  await page.getByText(/Please sign in to your TAMILAN CAREERS account/i).waitFor();

  await load("community-legal.html");
  for (const id of ["terms", "privacy", "rules", "grievance", "retention", "adsense"]) {
    assert.equal(await page.locator("#" + id).count(), 1, "Community policy section #" + id + " should exist");
  }
  assert.ok((await page.locator("body").innerText()).includes("Pre-launch legal review required"), "Policy page should clearly disclose its draft/pre-launch status");

  await page.addInitScript(() => { window.__communityAuthenticated = true; });
  await load("messages.html?auth=1");
  assert.equal(await page.evaluate(() => window.__communityAuthenticated), true, "Authenticated fixture should persist through navigation");
  await page.waitForFunction(() => (window.__communityAuthCallbacks || []).length >= 2);
  await page.evaluate(() => (window.__communityAuthCallbacks || []).forEach(callback => callback("SIGNED_IN", { user: { id: "member-1", user_metadata: { full_name: "Test Member" } } })));
  await page.waitForTimeout(500);
  const authDebug = await page.evaluate(() => ({ flag: window.__communityAuthenticated, callbacks: (window.__communityAuthCallbacks || []).length, ownHidden: document.getElementById("tcOwnProfileFields")?.hidden, ownStatus: document.getElementById("tcOwnProfileStatus")?.innerText, accountStatus: document.getElementById("currentStatus")?.innerText }));
  assert.equal(authDebug.ownHidden, false, "Authenticated profile editor should become visible: " + JSON.stringify(authDebug));
  await page.getByText("Incoming").waitFor();
  await page.getByText("Waiting Member").waitFor();
  assert.equal(await page.locator(".tc-live-request-row [data-live-decision='approved']").count(), 1, "Live host should see a pending request and an approval action");
  await page.locator(".tc-live-join").click();
  await page.getByText("Join request pending · waiting for host").waitFor();
  await page.locator(".tc-live-request-row [data-live-decision='approved']").click();
  await page.getByText("Participant approved.").waitFor();
  await page.getByText("Approved participants (1)").waitFor();
  assert.equal(await page.getByText("Approved Member").count(), 1, "Host should see approved participants");
  page.once("dialog", dialog => dialog.accept());
  await page.locator("[data-live-remove='1']").click();
  await page.getByText("Participant disconnected and removed from the session.").waitFor();
  page.once("dialog", dialog => dialog.accept());
  await page.locator("[data-live-action='ended'][data-room-id='live-host-1']").click();
  await page.getByText("Live room ended.").waitFor();



  assert.equal(await page.locator("#tcOwnDisplayName").inputValue(), "Public Member", "Authenticated member should load their profile name");
  await page.locator("#tcOwnDisplayName").fill("Updated Test Member");
  await page.locator("#tcOwnBio").fill("Learning web development and preparing for exams");
  await page.locator("#tcOwnVisibility").selectOption("members");
  await page.locator("#tcOwnProfileSave").click();
  await page.getByText(/Community Profile சேமிக்கப்பட்டது/).waitFor();
  await page.locator("#tcSettingsOpen").click();
  await page.locator("#tcSettingsPanel").waitFor({ state: "visible" });
  assert.equal(await page.locator("#tcSettingsFields").isVisible(), true, "Signed-in members should see personal community settings");
  assert.equal(await page.locator("#tcSettingVisibility").inputValue(), "members", "Settings should load safe database defaults when no row exists");
  await page.locator("label.tc-setting-row:has(#tcSettingEmail)").click();
  await page.locator("#tcSettingsSave").click();
  await page.getByText("Saved successfully.").waitFor();

  assert.equal(await page.locator("#currentName").innerText(), "Updated Test Member", "Profile save should update the visible account name");
  assert.equal(await page.locator("#chatList .chatrow").count(), 1, "Authenticated member should see only database-backed conversation threads");
  await page.locator(".tc-message-member").click({force:true});
  await page.getByText("Private conversation · Text 1 hour · Voice 30 minutes").waitFor();
  assert.equal(await page.locator("#tcVoiceRecord").isEnabled(), true, "Authenticated chat participants should be able to start an audio-only recording");
  assert.equal(await page.locator("#tcVoiceSend").isHidden(), true, "Voice notes must require explicit preview and send");
  await page.locator("#tcVoiceRecord").click();
  await page.getByText("Recording… microphone active").waitFor();
  assert.equal(await page.evaluate(() => window.__voiceConstraints?.video), false, "Voice recording must not request a camera stream");
  await page.locator("#tcVoiceRecord").click();
  await page.waitForFunction(() => document.getElementById("tcVoicePreview")?.hidden === false);
  assert.equal(await page.locator("#tcVoiceSend").isVisible(), true, "Stopping a recording should reveal the preview and explicit send action");
  await page.locator("#tcVoiceCancel").click();
  assert.equal(await page.locator("#tcVoicePreview").isHidden(), true, "Cancel should discard the voice preview");
  assert.equal(await page.locator("#tcVoiceSend").isHidden(), true, "Cancel should hide the send action");
  assert.equal(await page.locator("#messageInput").isEnabled(), true, "A direct conversation should enable the message composer");
  assert.equal(await page.locator("#tcFriendRequests .accept").count(), 1, "Authenticated member should see an incoming friend request");
  assert.equal(await page.locator("#tcFriendRequests .decline").count(), 1, "Authenticated member should be able to decline a friend request");


  assert.deepEqual(serverErrors, [], "Community guest pages should not throw uncaught JavaScript errors");
  await context.close();
  console.log("Community guest browser smoke passed: public feed/job cards, public profile view, image-only picker, guest action login gates, authenticated profile editing, friend request inbox, private chat thread and composer, mobile overflow, Super Admin login guard, member appeal login guard, and policy sections.");
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
