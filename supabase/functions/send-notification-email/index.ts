import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const allowedOrigins = ["https://tamilancareers.in", "https://www.tamilancareers.in"];
const corsHeadersFor = (origin?: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.includes(origin) ? origin : "https://tamilancareers.in",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

const json = (status: number, body: Record<string, unknown>, origin?: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersFor(origin), "Content-Type": "application/json" },
  });

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeadersFor(origin) });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" }, origin);

  if (origin && !allowedOrigins.includes(origin)) {
    return json(403, { error: "Origin not allowed" }, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(503, { error: "Supabase function configuration is incomplete" }, origin);
  }
  if (!resendApiKey || !fromEmail) {
    return json(503, { error: "Email delivery is not configured yet" }, origin);
  }

  const authorization = req.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return json(401, { error: "Authentication required" }, origin);

  let payload: { notification_id?: unknown };
  try {
    payload = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON body" }, origin);
  }

  const notificationId = typeof payload.notification_id === "string" ? payload.notification_id : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(notificationId)) {
    return json(400, { error: "A valid notification_id is required" }, origin);
  }

  const token = authorization.slice("Bearer ".length);
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user?.id || !authData.user.email) {
    return json(401, { error: "Valid signed-in user with an email address required" }, origin);
  }
  const userId = authData.user.id;

  const { data: preference, error: preferenceError } = await userClient
    .from("tc_email_notification_preferences")
    .select("email_enabled")
    .eq("user_id", userId)
    .maybeSingle();
  if (preferenceError) return json(500, { error: "Could not read email preference" }, origin);
  if (preference?.email_enabled !== true) {
    return json(403, { error: "Email notifications are not enabled for this account" }, origin);
  }

  const { data: notification, error: notificationError } = await userClient
    .from("tc_notifications")
    .select("id,user_id,title,body")
    .eq("id", notificationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (notificationError) return json(500, { error: "Could not read notification" }, origin);
  if (!notification) return json(404, { error: "Notification not found" }, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: claim, error: claimError } = await admin
    .from("tc_notification_email_deliveries")
    .insert({ notification_id: notificationId, user_id: userId, delivery_status: "sending" })
    .select("id")
    .maybeSingle();

  let deliveryId = claim?.id;
  if (claimError?.code === "23505") {
    const { data: existing, error: existingError } = await admin
      .from("tc_notification_email_deliveries")
      .select("id,delivery_status")
      .eq("notification_id", notificationId)
      .maybeSingle();
    if (existingError || !existing) return json(500, { error: "Could not check delivery status" }, origin);
    if (existing.delivery_status === "sent") return json(200, { status: "already_sent" }, origin);
    if (existing.delivery_status === "sending") return json(409, { status: "already_processing" }, origin);
    const { data: retry, error: retryError } = await admin
      .from("tc_notification_email_deliveries")
      .update({ delivery_status: "sending", error_message: null, updated_at: new Date().toISOString() })
      .eq("id", existing.id)
      .eq("delivery_status", "failed")
      .select("id")
      .maybeSingle();
    if (retryError || !retry) return json(409, { status: "already_processing" }, origin);
    deliveryId = retry.id;
  } else if (claimError || !deliveryId) {
    return json(500, { error: "Could not reserve email delivery" }, origin);
  }

  const title = String(notification.title ?? "TAMILAN CAREERS Notification").slice(0, 180);
  const body = String(notification.body ?? "").slice(0, 8000);
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.6;color:#172033"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(body).replace(/\n/g, "<br>")}</p><p><a href="https://tamilancareers.in/">Open TAMILAN CAREERS</a></p></body></html>`;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `tc-notification-${notificationId}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [authData.user.email],
        subject: title,
        html,
        text: body + "\n\nTAMILAN CAREERS: https://tamilancareers.in/",
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || typeof result.id !== "string") {
      const message = String(result.message ?? "Resend rejected the email").slice(0, 500);
      await admin.from("tc_notification_email_deliveries").update({
        delivery_status: "failed", error_message: message, updated_at: new Date().toISOString(),
      }).eq("id", deliveryId);
      return json(502, { error: "Email provider rejected the message" }, origin);
    }
    await admin.from("tc_notification_email_deliveries").update({
      delivery_status: "sent",
      resend_message_id: result.id,
      sent_at: new Date().toISOString(),
      error_message: null,
      updated_at: new Date().toISOString(),
    }).eq("id", deliveryId);
    return json(200, { status: "sent" }, origin);
  } catch {
    await admin.from("tc_notification_email_deliveries").update({
      delivery_status: "failed", error_message: "Email provider request failed",
      updated_at: new Date().toISOString(),
    }).eq("id", deliveryId);
    return json(502, { error: "Email provider request failed" }, origin);
  }
});
