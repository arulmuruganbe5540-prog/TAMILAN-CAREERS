import { createClient } from "npm:@supabase/supabase-js@2";
import { classifyExternalMarket, evaluateExternalJobPublicationGate } from "../_shared/external-job-publication-gates.ts";
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";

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
const PAGE_SIZE = 500;
const MAX_PAGES_PER_REQUEST = 10;

type Cursor = { cursor_reviewed_at: string | null; cursor_candidate_id: string | null; version: number };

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
  const publishLimit = Math.max(1, Math.min(20, requestedLimit));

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

  const moduleControls = await loadModuleControlSnapshot(admin, ["global_automation", "private_jobs", "international_jobs"]);
  if (!moduleControls.ok) return reply({ error: "Private/International automation control state is unavailable; publication stopped safely." }, 503);
  if (!isModuleEnabled(moduleControls, "global_automation")) return reply({ ok: true, paused: true, published: 0, note: "Global automation is paused by the Owner. No records or queue cursor were changed." }, 423);
  if (!isModuleEnabled(moduleControls, "private_jobs") && !isModuleEnabled(moduleControls, "international_jobs")) {
    return reply({ ok: true, paused: true, published: 0, note: "Both Private and International job automation modules are paused. No records or queue cursor were changed." }, 423);
  }

  const { data: cursorRows, error: cursorError } = await admin.rpc("tc_get_external_job_publisher_cursor");
  if (cursorError || !cursorRows?.length) {
    return reply({ error: "Could not load durable external publisher cursor", detail: cursorError?.message || "Cursor state is missing" }, 500);
  }
  let cursor = cursorRows[0] as Cursor;
  let eligible = 0, published = 0, blocked = 0, failed = 0, publishAttempts = 0, checked = 0;
  let pagesScanned = 0, cursorAdvanced = false, cycleReset = false, hasMoreCandidates = false;
  const results: Array<Record<string, unknown>> = [];

  for (let pageNumber = 0; pageNumber < MAX_PAGES_PER_REQUEST; pageNumber++) {
    const { data: candidates, error: candidateError } = await admin.rpc("tc_get_external_job_candidate_queue_page", {
      p_after_reviewed_at: cursor.cursor_reviewed_at,
      p_after_candidate_id: cursor.cursor_candidate_id,
      p_page_size: PAGE_SIZE,
    });
    if (candidateError) {
      return reply({ error: "Could not load verified candidate page", detail: candidateError.message, checked, published }, 500);
    }

    if (!candidates?.length) {
      if (publish) {
        const { data: reset, error: resetError } = await admin.rpc("tc_advance_external_job_publisher_cursor", {
          p_expected_version: cursor.version,
          p_cursor_reviewed_at: null,
          p_cursor_candidate_id: null,
          p_reset: true,
        });
        if (resetError || reset !== true) {
          return reply({ error: "Could not reset completed external publisher scan cycle", detail: resetError?.message || "Cursor compare-and-swap failed", checked, published }, 409);
        }
        cycleReset = true;
        cursorAdvanced = true;
      }
      break;
    }

    pagesScanned++;
    const sourceIds = [...new Set(candidates.map((candidate: Record<string, unknown>) => candidate.source_id).filter(Boolean))];
    const { data: sources, error: sourceError } = await admin.from("external_job_sources")
      .select("id,source_name,source_type,country,base_url,enabled")
      .in("id", sourceIds);
    if (sourceError) return reply({ error: "Could not load registered employer sources", detail: sourceError.message, checked, published }, 500);
    const sourceMap = new Map((sources || []).map((source: Record<string, unknown>) => [source.id, source]));

    let lastProcessed: Record<string, unknown> | null = null;
    for (const candidate of candidates as Array<Record<string, unknown>>) {
      const source = sourceMap.get(candidate.source_id) as Record<string, unknown> | undefined;
      const verification = candidate.verification && typeof candidate.verification === "object"
        ? candidate.verification as Record<string, unknown> : {};
      const analysis = verification.analysis && typeof verification.analysis === "object"
        ? verification.analysis as Record<string, unknown> : {};

      if (!source) {
        blocked++;
        results.push({ id: candidate.id, title: candidate.title, eligible: false, reasons: ["registered_employer_source_not_found"] });
      } else {
        const market = classifyExternalMarket(source);
        const moduleKey = market === "indian_private" ? "private_jobs" : market === "international" ? "international_jobs" : "";
        if (!moduleKey || !isModuleEnabled(moduleControls, moduleKey)) {
          blocked++;
          results.push({ id: candidate.id, title: candidate.title, market, eligible: false, reasons: [moduleKey ? "automation_module_paused" : "market_not_explicitly_classified"] });
        } else {
          const gate = evaluateExternalJobPublicationGate({ source, candidate, analysis, verification });
          if (!gate.eligible) {
          blocked++;
          results.push({ id: candidate.id, title: candidate.title, market: gate.market, eligible: false, reasons: gate.reasons });
        } else {
          eligible++;
          if (!publish) {
            results.push({ id: candidate.id, title: candidate.title, market: gate.market, eligible: true, published: false, note: "Preview only; no database rows were changed." });
          } else if (publishAttempts < publishLimit) {
            publishAttempts++;
            const { data, error } = await admin.rpc("tc_publish_verified_external_job_candidate", { p_candidate_id: candidate.id });
            if (error || !data?.success) {
              failed++;
              results.push({ id: candidate.id, title: candidate.title, market: gate.market, eligible: true, published: false, error: error?.message || "Publisher did not confirm success" });
              // Keep the failed row at the cursor boundary so a transient error is retried.
              checked++;
              hasMoreCandidates = true;
              break;
            } else {
              published++;
              results.push({
                id: candidate.id, title: candidate.title, market: gate.market,
                eligible: true, published: true, job_id: data.job_id,
                destination_table: data.table, idempotent: data.idempotent === true,
              });
            }
          } else {
            hasMoreCandidates = true;
            break;
          }
        }
        }
      }
      checked++;
      lastProcessed = candidate;
    }

    if (!publish) {
      // Preview traverses pages without changing the persisted cursor. It is bounded
      // so a large queue cannot make a manual preview request run indefinitely.
      cursor = {
        cursor_reviewed_at: candidates[candidates.length - 1].reviewed_at ?? "-infinity",
        cursor_candidate_id: candidates[candidates.length - 1].id,
        version: cursor.version,
      };
      if (candidates.length < PAGE_SIZE) break;
      continue;
    }

    if (lastProcessed) {
      const cursorTimestamp: string = typeof lastProcessed.reviewed_at === "string"
        ? lastProcessed.reviewed_at : "-infinity";
      const cursorCandidateId: string = String(lastProcessed.id);
      const { data: advanced, error: advanceError } = await admin.rpc("tc_advance_external_job_publisher_cursor", {
        p_expected_version: cursor.version,
        p_cursor_reviewed_at: cursorTimestamp,
        p_cursor_candidate_id: cursorCandidateId,
        p_reset: false,
      });
      if (advanceError || advanced !== true) {
        return reply({ error: "External publisher cursor compare-and-swap failed; retry is safe because publication is idempotent", detail: advanceError?.message || "Cursor version conflict", checked, published }, 409);
      }
      cursor = { cursor_reviewed_at: cursorTimestamp, cursor_candidate_id: cursorCandidateId, version: cursor.version + 1 };
      cursorAdvanced = true;
    }

    if (hasMoreCandidates || candidates.length < PAGE_SIZE) break;
  }

  return reply({
    ok: failed === 0,
    publish_requested: publish,
    dry_run: !publish,
    checked,
    pages_scanned: pagesScanned,
    page_size: PAGE_SIZE,
    max_pages_per_request: MAX_PAGES_PER_REQUEST,
    publish_limit: publishLimit,
    has_more_candidates: hasMoreCandidates || pagesScanned === MAX_PAGES_PER_REQUEST,
    cursor_advanced: cursorAdvanced,
    scan_cycle_reset: cycleReset,
    eligible,
    published,
    blocked,
    failed,
    results,
    note: publish
      ? "Only manually verified employer-source candidates passing all gates were sent to the atomic publisher. The durable keyset cursor advances only over processed rows; retries are safe and each request is bounded."
      : "Preview only. No jobs or cursor state were changed. Results are read from the current durable queue position and bounded to a maximum of ten pages."
  });
});
