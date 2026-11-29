import { createClient } from "npm:@supabase/supabase-js@2";
import { evaluateExternalJobPublicationGate } from "../_shared/external-job-publication-gates.ts";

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
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!url || !serviceKey || !anonKey) return reply({ error: "Server configuration missing" }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  let body: Record<string, unknown> = {};
  try {
    const value = await req.json();
    if (value && typeof value === "object" && !Array.isArray(value)) body = value;
  } catch { /* Empty scheduled requests default to preview-only. */ }
  const publish = body.publish === true;
  const requestedLimit = Number.isInteger(body.limit) ? Number(body.limit) : 10;
  // Keep publication batches small, but scan a wider verified queue so an
  // older blocked candidate cannot permanently hide later eligible records.
  const publishLimit = Math.max(1, Math.min(20, requestedLimit));
  const scanLimit = 500;

  let superAdminAuthorized = false;
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (token) {
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (!userError && userData.user) {
      const { data: roles, error: roleError } = await admin.from("user_roles")
        .select("role").eq("user_id", userData.user.id).eq("role", "super_admin").limit(1);
      const { data: aal, error: aalError } = await userClient.auth.mfa.getAuthenticatorAssuranceLevel(token);
      superAdminAuthorized = !roleError && !!roles?.length && !aalError && aal?.currentLevel === "aal2";
    }
  }

  let cronAuthorized = false;
  if (!superAdminAuthorized) {
    const timestamp = req.headers.get("x-cron-timestamp") || "";
    const signature = req.headers.get("x-cron-signature") || "";
    if (timestamp && signature) {
      const { data, error } = await admin.rpc("tc_verify_job_source_scan_signature", {
        p_timestamp: timestamp, p_signature: signature,
      });
      cronAuthorized = !error && data === true;
    }
  }
  if (!superAdminAuthorized && !cronAuthorized) {
    return reply({ error: "Super Admin AAL2 or a valid signed scheduler request is required" }, 401);
  }

  const { data: candidates, error: candidateError } = await admin.from("external_job_candidates")
    .select("id,source_id,title,official_url,country,region,source_type,verification,status,reviewed_by,reviewed_at")
    .eq("status", "verified")
    .order("reviewed_at", { ascending: true })
    .limit(scanLimit);
  if (candidateError) return reply({ error: "Could not load verified candidates", detail: candidateError.message }, 500);
  if (!candidates?.length) {
    return reply({ ok: true, publish_requested: publish, eligible: 0, published: 0, blocked: 0, results: [], note: "No verified candidates are waiting for publication." });
  }

  const sourceIds = [...new Set(candidates.map(candidate => candidate.source_id))];
  const { data: sources, error: sourceError } = await admin.from("external_job_sources")
    .select("id,source_name,source_type,country,base_url,enabled")
    .in("id", sourceIds);
  if (sourceError) return reply({ error: "Could not load registered employer sources", detail: sourceError.message }, 500);
  const sourceMap = new Map((sources || []).map(source => [source.id, source]));

  let eligible = 0, published = 0, blocked = 0, failed = 0, publishAttempts = 0;
  const results: Array<Record<string, unknown>> = [];

  for (const candidate of candidates) {
    const source = sourceMap.get(candidate.source_id);
    const verification = candidate.verification && typeof candidate.verification === "object"
      ? candidate.verification as Record<string, unknown> : {};
    const analysis = verification.analysis && typeof verification.analysis === "object"
      ? verification.analysis as Record<string, unknown> : {};
    if (!source) {
      blocked++;
      results.push({ id: candidate.id, title: candidate.title, eligible: false, reasons: ["registered_employer_source_not_found"] });
      continue;
    }

    const gate = evaluateExternalJobPublicationGate({
      source,
      candidate,
      analysis,
      verification,
    });
    if (!gate.eligible) {
      blocked++;
      results.push({ id: candidate.id, title: candidate.title, market: gate.market, eligible: false, reasons: gate.reasons });
      continue;
    }
    eligible++;

    if (!publish) {
      results.push({ id: candidate.id, title: candidate.title, market: gate.market, eligible: true, published: false, note: "Preview only; no database rows were changed." });
      continue;
    }

    if (publishAttempts >= publishLimit) break;
    publishAttempts++;
    const { data, error } = await admin.rpc("tc_publish_verified_external_job_candidate", {
      p_candidate_id: candidate.id,
    });
    if (error || !data?.success) {
      failed++;
      results.push({ id: candidate.id, title: candidate.title, market: gate.market, eligible: true, published: false, error: error?.message || "Publisher did not confirm success" });
      continue;
    }
    published++;
    results.push({
      id: candidate.id, title: candidate.title, market: gate.market,
      eligible: true, published: true, job_id: data.job_id,
      destination_table: data.table, idempotent: data.idempotent === true,
    });
  }

  return reply({
    ok: failed === 0,
    publish_requested: publish,
    dry_run: !publish,
    checked: results.length,
    scan_limit: scanLimit,
    publish_limit: publishLimit,
    has_more_candidates: candidates.length === scanLimit,
    eligible,
    published,
    blocked,
    failed,
    results,
    note: publish
      ? "Only manually verified, gate-passing employer-source candidates were sent to the atomic database publisher. Publication is capped per request; the wider scan skips blocked older candidates."
      : "Preview only. No jobs were published and no database rows were changed. The wider scan checks past blocked older candidates."
  });
});
