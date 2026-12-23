import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGIN = "https://tamilancareers.in";
const H = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-cron-timestamp, x-cron-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: H });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return reply({ error: "Origin not allowed" }, 403);

  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !serviceKey) return reply({ error: "Server configuration missing" }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const timestamp = req.headers.get("x-cron-timestamp") || "";
  const signature = req.headers.get("x-cron-signature") || "";
  const { data: authorized, error: authError } = await admin.rpc("tc_verify_job_source_scan_signature", {
    p_timestamp: timestamp, p_signature: signature,
  });
  if (authError || authorized !== true) return reply({ error: "Unauthorized" }, 401);

  let limit = 15;
  try {
    const body = await req.json();
    if (Number.isInteger(body?.limit)) limit = Math.max(1, Math.min(30, body.limit));
  } catch { /* scheduled invocation uses default */ }

  // Only inspect candidates that have already passed the AI decision and original-writing gates.
  // This prevents older pending/manual-review rows from occupying every batch forever.
  const { data: candidates, error } = await admin.from("external_job_candidates")
    .select("id,verification,status")
    .eq("status", "pending")
    .filter("verification->analysis->ai_review->>admin_recommendation", "eq", "AutoPublishEligible")
    .filter("verification->analysis->ai_review->>human_approval_required", "eq", "false")
    .filter("verification->analysis->editorial->>status", "eq", "completed")
    .order("discovered_at", { ascending: true })
    .limit(limit);
  if (error) return reply({ error: "Could not load eligible external candidates", detail: error.message }, 500);

  let checked = 0, published = 0, duplicates = 0, held = 0, failed = 0;
  const results: Array<Record<string, unknown>> = [];
  for (const candidate of candidates || []) {
    const analysis = candidate.verification?.analysis;
    const ai = analysis?.ai_review;
    if (!analysis || !ai || ai.status !== "completed") continue;
    checked++;
    const fields = analysis.fields;
    if (!fields || typeof fields !== "object") { held++; continue; }
    try {
      const { data, error: rpcError } = await admin.rpc("tc_publish_verified_external_candidate", {
        p_candidate_id: candidate.id,
        p_fields: fields,
      });
      if (rpcError) throw new Error(rpcError.message);
      const result = data as Record<string, unknown>;
      if (result?.published === true) published++;
      else if (result?.duplicate === true) duplicates++;
      else held++;
      results.push({ candidate_id: candidate.id, ...result });
    } catch (e) {
      failed++;
      results.push({ candidate_id: candidate.id, error: String(e instanceof Error ? e.message : e).slice(0, 200) });
    }
  }
  return reply({
    ok: true, checked, published, duplicates, held, failed,
    results,
    eligible_gate: "AutoPublishEligible + human_approval_required=false + original editorial completed; the database RPC re-checks all facts and expiry gates.",
    note: "Only new, strictly verified external candidates are inserted. Existing job rows are never updated or deleted."
  });
});