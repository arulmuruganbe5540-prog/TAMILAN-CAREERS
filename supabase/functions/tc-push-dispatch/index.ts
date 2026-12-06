import { createClient } from "npm:@supabase/supabase-js@2";
import { buildPushPayload } from "npm:@block65/webcrypto-web-push@2.0.0";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const decodeSecretSet = (raw: string | undefined): string | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const value = parsed.default || Object.values(parsed)[0];
    return typeof value === "string" ? value : null;
  } catch {
    return raw;
  }
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);

  try {
    const timestamp = req.headers.get("x-cron-timestamp") ?? "";
    const signature = req.headers.get("x-cron-signature") ?? "";
    if (!/^\d{10,}$/.test(timestamp) || !/^[a-f0-9]{64}$/i.test(signature)) {
      return json({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKey = decodeSecretSet(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"));
    const serviceRoleKey = decodeSecretSet(Deno.env.get("SUPABASE_SECRET_KEYS"));
    if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
      return json({ error: "Push worker configuration is incomplete" }, 503);
    }

    const authClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authorized, error: authError } = await authClient.rpc(
      "tc_verify_job_source_scan_signature",
      { p_timestamp: timestamp, p_signature: signature },
    );
    if (authError || authorized !== true) return json({ error: "Unauthorized" }, 401);

    const publicKey = Deno.env.get("TC_VAPID_PUBLIC_KEY") ?? "";
    const privateKey = Deno.env.get("TC_VAPID_PRIVATE_KEY") ?? "";
    const subject = Deno.env.get("TC_VAPID_SUBJECT") ?? "";
    if (!publicKey || !privateKey || !/^(mailto:|https:\/\/)/.test(subject)) {
      return json({ status: "provider_not_configured", queued: 0, sent: 0 }, 200);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const now = new Date().toISOString();
    // Recover claims abandoned by a crashed or timed-out worker. Active claims younger
    // than 15 minutes are left untouched so concurrent dispatchers do not steal work.
    const staleLockBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: recoveredRows, error: recoveryError } = await admin
      .from("tc_push_notification_queue")
      .update({
        delivery_status: "failed",
        locked_at: null,
        next_attempt_at: now,
        last_error: "Recovered an abandoned dispatch claim",
        updated_at: now,
      })
      .eq("delivery_status", "processing")
      .lt("locked_at", staleLockBefore)
      .select("id");
    if (recoveryError) throw recoveryError;
    const recovered = recoveredRows?.length ?? 0;

    const { data: candidates, error: listError } = await admin
      .from("tc_push_notification_queue")
      .select("id,notification_id,user_id,delivery_status,attempt_count")
      .in("delivery_status", ["pending", "failed"])
      .lte("next_attempt_at", now)
      .order("created_at", { ascending: true })
      .limit(20);
    if (listError) throw listError;

    let sent = 0, skipped = 0, retried = 0, stale = 0, claimed = 0;
    for (const candidate of candidates ?? []) {
      const { data: lock, error: lockError } = await admin
        .from("tc_push_notification_queue")
        .update({
          delivery_status: "processing",
          locked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", candidate.id)
        .eq("delivery_status", candidate.delivery_status)
        .select("id")
        .maybeSingle();
      if (lockError) throw lockError;
      if (!lock) continue;
      claimed++;

      try {
        const [{ data: settings, error: settingsError }, { data: restrictions, error: restrictionError }, { data: subscriptions, error: subscriptionError }] = await Promise.all([
          admin.from("tc_chat_settings").select("push_notifications").eq("user_id", candidate.user_id).maybeSingle(),
          admin.from("tc_user_restrictions").select("id").eq("user_id", candidate.user_id).eq("active", true)
            .in("restriction_type", ["temporary_suspension", "permanent_ban", "read_only"])
            .or("ends_at.is.null,ends_at.gt." + now).limit(1),
          admin.from("tc_push_subscriptions").select("id,endpoint,p256dh,auth,expiration_time").eq("user_id", candidate.user_id),
        ]);
        if (settingsError || restrictionError || subscriptionError) throw new Error("Could not verify recipient eligibility");
        if (settings?.push_notifications !== true || (restrictions?.length ?? 0) > 0 || !(subscriptions?.length)) {
          await admin.from("tc_push_notification_queue").update({
            delivery_status: "skipped", locked_at: null, updated_at: new Date().toISOString(),
          }).eq("id", candidate.id);
          skipped++;
          continue;
        }

        let delivered = false;
        for (const sub of subscriptions) {
          try {
            const payload = await buildPushPayload({
              data: {
                title: "TAMILAN CAREERS",
                body: "You have a new community notification. Open TAMILAN CAREERS to view it.",
                url: "/messages.html",
              },
              options: { ttl: 300, urgency: "normal" },
            }, {
              endpoint: sub.endpoint,
              expirationTime: sub.expiration_time ?? null,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            }, { subject, publicKey, privateKey });

            const response = await fetch(sub.endpoint, payload);
            if (response.status === 404 || response.status === 410) {
              await admin.from("tc_push_subscriptions").delete().eq("id", sub.id);
              stale++;
            } else if (response.ok) {
              delivered = true;
            }
          } catch {
            // Continue to other registered devices; do not log subscription secrets or endpoints.
          }
        }

        if (delivered) {
          const { error } = await admin.from("tc_push_notification_queue").update({
            delivery_status: "sent", sent_at: new Date().toISOString(), locked_at: null,
            last_error: null, updated_at: new Date().toISOString(),
          }).eq("id", candidate.id);
          if (error) throw error;
          sent++;
        } else {
          const attempts = Number(candidate.attempt_count ?? 0) + 1;
          if (attempts >= 12) {
            await admin.from("tc_push_notification_queue").update({
              delivery_status: "skipped", attempt_count: 12, locked_at: null,
              last_error: "Maximum delivery attempts reached", updated_at: new Date().toISOString(),
            }).eq("id", candidate.id);
            skipped++;
            continue;
          }
          const noDevicesRemain = await admin.from("tc_push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", candidate.user_id);
          if (!noDevicesRemain.error && (noDevicesRemain.count ?? 0) === 0) {
            await admin.from("tc_push_notification_queue").update({
              delivery_status: "skipped", attempt_count: attempts, locked_at: null,
              last_error: "No active device subscriptions", updated_at: new Date().toISOString(),
            }).eq("id", candidate.id);
            skipped++;
          } else {
            const delaySeconds = Math.min(3600, 60 * (2 ** Math.min(attempts, 6)));
            await admin.from("tc_push_notification_queue").update({
              delivery_status: "failed", attempt_count: attempts,
              next_attempt_at: new Date(Date.now() + delaySeconds * 1000).toISOString(),
              locked_at: null, last_error: "Push provider delivery failed",
              updated_at: new Date().toISOString(),
            }).eq("id", candidate.id);
            retried++;
          }
        }
      } catch {
        const attempts = Number(candidate.attempt_count ?? 0) + 1;
        if (attempts >= 12) {
          await admin.from("tc_push_notification_queue").update({
            delivery_status: "skipped", attempt_count: 12, locked_at: null,
            last_error: "Maximum delivery attempts reached", updated_at: new Date().toISOString(),
          }).eq("id", candidate.id);
          skipped++;
          continue;
        }
        const delaySeconds = Math.min(3600, 60 * (2 ** Math.min(attempts, 6)));
        await admin.from("tc_push_notification_queue").update({
          delivery_status: "failed", attempt_count: attempts,
          next_attempt_at: new Date(Date.now() + delaySeconds * 1000).toISOString(),
          locked_at: null, last_error: "Push dispatch processing failed",
          updated_at: new Date().toISOString(),
        }).eq("id", candidate.id);
        retried++;
      }
    }

    return json({ ok: true, recovered, claimed, sent, skipped, retried, stale_subscriptions_removed: stale, processed_at: now });
  } catch {
    return json({ error: "Push dispatch failed safely" }, 500);
  }
});
