import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const allowedOrigins = ["https://tamilancareers.in", "https://www.tamilancareers.in"];
const corsHeadersFor = (origin?: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.includes(origin) ? origin : "https://tamilancareers.in",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-timestamp, x-cron-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (status: number, body: Record<string, unknown>, origin?: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeadersFor(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char] ?? char);

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeadersFor(origin) });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" }, origin);
  if (origin && !allowedOrigins.includes(origin)) return json(403, { error: "Origin not allowed" }, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
  if (!supabaseUrl || !serviceRoleKey || !anonKey) return json(503, { error: "Supabase function configuration is incomplete" }, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const timestamp = req.headers.get("x-cron-timestamp") ?? "";
  const signature = req.headers.get("x-cron-signature") ?? "";
  let cronAuthorized = false;
  if (timestamp && signature) {
    const { data, error } = await admin.rpc("tc_verify_job_source_scan_signature", {
      p_timestamp: timestamp, p_signature: signature,
    });
    cronAuthorized = !error && data === true;
  }

  let userClient: ReturnType<typeof createClient> | null = null;
  let userId = "";
  let recipientEmail = "";
  let notificationId = "";
  if (!cronAuthorized) {
    const authorization = req.headers.get("authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return json(401, { error: "Authentication required" }, origin);
    let payload: { notification_id?: unknown };
    try { payload = await req.json(); } catch { return json(400, { error: "Invalid JSON body" }, origin); }
    notificationId = typeof payload.notification_id === "string" ? payload.notification_id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(notificationId)) {
      return json(400, { error: "A valid notification_id is required" }, origin);
    }
    userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user?.id || !authData.user.email) return json(401, { error: "Valid signed-in user with an email address required" }, origin);
    userId = authData.user.id;
    recipientEmail = authData.user.email;
    const { data: preference, error: preferenceError } = await userClient
      .from("tc_email_notification_preferences").select("email_enabled").eq("user_id", userId).maybeSingle();
    if (preferenceError) return json(500, { error: "Could not read email preference" }, origin);
    if (preference?.email_enabled !== true) return json(403, { error: "Email notifications are not enabled for this account" }, origin);
  }

  if (!resendApiKey || !fromEmail) {
    return cronAuthorized
      ? json(200, { status: "provider_not_configured", sent: 0 }, origin)
      : json(503, { error: "Email delivery is not configured yet" }, origin);
  }

  async function sendOne(notification: { id: string; title: string | null; body: string | null }, recipientId: string, email: string) {
    const { data: claim, error: claimError } = await admin.from("tc_notification_email_deliveries")
      .insert({ notification_id: notification.id, user_id: recipientId, delivery_status: "sending" })
      .select("id").maybeSingle();
    let deliveryId = claim?.id;
    if (claimError?.code === "23505") {
      const { data: existing, error: existingError } = await admin.from("tc_notification_email_deliveries")
        .select("id,delivery_status,updated_at").eq("notification_id", notification.id).maybeSingle();
      if (existingError || !existing) return "failed";
      if (existing.delivery_status === "sent" || existing.delivery_status === "sending") return "skipped";
      if (existing.delivery_status === "failed" && existing.updated_at && Date.now() - Date.parse(existing.updated_at) < 60 * 60 * 1000) return "skipped";
      const { data: retry, error: retryError } = await admin.from("tc_notification_email_deliveries")
        .update({ delivery_status: "sending", error_message: null, updated_at: new Date().toISOString() })
        .eq("id", existing.id).eq("delivery_status", "failed").select("id").maybeSingle();
      if (retryError || !retry) return "skipped";
      deliveryId = retry.id;
    } else if (claimError || !deliveryId) return "failed";

    const title = String(notification.title ?? "TAMILAN CAREERS Notification").slice(0, 180);
    const body = String(notification.body ?? "").slice(0, 8000);
    const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.6;color:#172033"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(body).replace(/\n/g, "<br>")}</p><p><a href="https://tamilancareers.in/">Open TAMILAN CAREERS</a></p></body></html>`;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Authorization": `Bearer ${resendApiKey}`, "Content-Type": "application/json", "Idempotency-Key": `tc-notification-${notification.id}` },
        body: JSON.stringify({ from: fromEmail, to: [email], subject: title, html, text: body + "\n\nTAMILAN CAREERS: https://tamilancareers.in/" }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || typeof result.id !== "string") {
        await admin.from("tc_notification_email_deliveries").update({
          delivery_status: "failed", error_message: String(result.message ?? "Resend rejected the email").slice(0, 500),
          updated_at: new Date().toISOString(),
        }).eq("id", deliveryId);
        return "failed";
      }
      await admin.from("tc_notification_email_deliveries").update({
        delivery_status: "sent", resend_message_id: result.id, sent_at: new Date().toISOString(),
        error_message: null, updated_at: new Date().toISOString(),
      }).eq("id", deliveryId);
      return "sent";
    } catch {
      await admin.from("tc_notification_email_deliveries").update({
        delivery_status: "failed", error_message: "Email provider request failed", updated_at: new Date().toISOString(),
      }).eq("id", deliveryId);
      return "failed";
    }
  }

  if (!cronAuthorized) {
    const { data: notification, error } = await userClient!.from("tc_notifications")
      .select("id,user_id,title,body").eq("id", notificationId).eq("user_id", userId).maybeSingle();
    if (error) return json(500, { error: "Could not read notification" }, origin);
    if (!notification) return json(404, { error: "Notification not found" }, origin);
    const status = await sendOne(notification, userId, recipientEmail);
    return json(status === "failed" ? 502 : 200, { status }, origin);
  }

  let sent = 0, skipped = 0, failed = 0, processed = 0;
  const { data: preferences, error: prefError } = await admin.from("tc_email_notification_preferences")
    .select("user_id").eq("email_enabled", true).limit(500);
  if (prefError) return json(500, { error: "Unable to load email preferences" }, origin);
  for (const preference of preferences ?? []) {
    if (processed >= 100) break;
    const { data: authData, error: authError } = await admin.auth.admin.getUserById(preference.user_id);
    if (authError || !authData.user?.email) continue;
    const { data: notifications, error: notificationError } = await admin.from("tc_notifications")
      .select("id,title,body").eq("user_id", preference.user_id)
      .gte("created_at", new Date(Date.now() - 15 * 60 * 1000).toISOString())
      .order("created_at", { ascending: true }).limit(50);
    if (notificationError) continue;
    for (const notification of notifications ?? []) {
      if (processed >= 100) break;
      const status = await sendOne(notification, preference.user_id, authData.user.email);
      if (status === "sent") { sent++; processed++; }
      else if (status === "failed") { failed++; processed++; }
      else skipped++;
    }
  }
  return json(200, { status: "processed", processed, sent, skipped, failed }, origin);
});