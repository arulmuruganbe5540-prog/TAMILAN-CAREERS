import { createClient } from "npm:@supabase/supabase-js@2";
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://tamilancareers.in",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-cron-timestamp, x-cron-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" },
});
function sameOfficialHost(candidate: string, base: string) {
  try { const a = new URL(candidate), b = new URL(base); return a.protocol === "https:" && (a.hostname === b.hostname || a.hostname.endsWith("." + b.hostname)); }
  catch { return false; }
}
function robotsAllows(text: string, pathname: string) {
  let active = false; const blocked: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim(); if (!line) continue;
    const i = line.indexOf(":"); if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase(), value = line.slice(i + 1).trim();
    if (key === "user-agent") active = value === "*" || /tamilan-careers/i.test(value);
    else if (active && key === "disallow" && value) blocked.push(value);
  }
  return !blocked.some(rule => rule === "/" || pathname.startsWith(rule));
}
async function readBounded(response: Response, max: number) {
  const reader = response.body?.getReader(); if (!reader) throw new Error("HTML response body is unavailable");
  const decoder = new TextDecoder(); let total = 0, output = "";
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      total += value.byteLength;
      if (total > max) { await reader.cancel().catch(() => {}); throw new Error("Official HTML page exceeds the 2 MB size limit"); }
      output += decoder.decode(value, { stream: true });
    }
  } finally { output += decoder.decode(); reader.releaseLock(); }
  return output;
}
function htmlToText(html: string) {
  return html.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|form|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => { const cp = Number(n); return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " "; })
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => { const cp = parseInt(n, 16); return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " "; })
    .replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 60000);
}
function tokenAal2(token: string) {
  try { const part = token.split(".")[1]; if (!part) return false; const p = part.replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "=".repeat((4 - p.length % 4) % 4))).aal === "aal2"; }
  catch { return false; }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return reply({ error: "Server configuration missing" }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const timestamp = req.headers.get("x-cron-timestamp") || "", signature = req.headers.get("x-cron-signature") || "";
  let cronAuthorized = false;
  if (timestamp && signature) {
    const { data, error } = await admin.rpc("tc_verify_job_source_scan_signature", { p_timestamp: timestamp, p_signature: signature });
    cronAuthorized = !error && data === true;
  }
  if (!cronAuthorized) {
    if (!token) return reply({ error: "Login required" }, 401);
    const { data: { user }, error } = await admin.auth.getUser(token);
    if (error || !user) return reply({ error: "Valid authenticated session required" }, 401);
    const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", user.id);
    if (!roles?.some((r) => r.role === "super_admin")) return reply({ error: "Super Admin permission required" }, 403);
    if (!tokenAal2(token)) return reply({ error: "Super Admin MFA verification (aal2) is required" }, 403);
  }
  const moduleControls = await loadModuleControlSnapshot(admin, ["global_automation","government_jobs"]);
  if (!moduleControls.ok) return reply({ error: "Government automation control state is unavailable; HTML extraction stopped safely." }, 503);
  if (!isModuleEnabled(moduleControls, "government_jobs")) return reply({ ok: true, paused: true, extracted: false, note: "Government job automation is paused by the Owner. No HTML was extracted." }, 423);
  let body: { review_id?: string };
  try { body = await req.json(); } catch { return reply({ error: "Valid JSON body required" }, 400); }
  if (!body.review_id || !/^[0-9a-f-]{36}$/i.test(body.review_id)) return reply({ error: "review_id is required" }, 400);
  const { data: review, error: reviewError } = await admin.from("government_notice_reviews")
    .select("id,source_id,title,official_url,details,verification,status,ai_extraction_status").eq("id", body.review_id).maybeSingle();
  if (reviewError || !review) return reply({ error: "Notice review record not found" }, 404);
  if (!["pending","needs_edit"].includes(review.status) || review.ai_extraction_status !== "pending") return reply({ error: "HTML extraction is allowed only for unprocessed pending or needs-edit notices" }, 409);
  const { data: source } = await admin.from("government_notice_sources")
    .select("base_url,authority,enabled").eq("id", review.source_id).maybeSingle();
  if (!source || source.enabled !== true || !sameOfficialHost(review.official_url, source.base_url)) return reply({ error: "Registered official source domain does not match or is disabled" }, 403);
  if (/\.pdf(?:$|[?#])/i.test(review.official_url)) return reply({ error: "This is a PDF; use the official PDF extractor" }, 415);
  const robotsUrl = new URL("/robots.txt", source.base_url).toString();
  let robots: Response | null = null;
  let robotsFailure = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      robots = await fetch(robotsUrl, {
        redirect: "error",
        headers: { "user-agent": "TAMILAN-CAREERS official notice reader/1.0", "accept": "text/plain,*/*;q=0.8" },
        signal: AbortSignal.timeout(6000),
      });
      break;
    } catch (error) {
      robotsFailure = String(error).slice(0, 220);
      console.warn("official_robots_fetch_failed", JSON.stringify({ host: new URL(source.base_url).hostname, attempt, reason: robotsFailure }));
    }
  }
  if (!robots) return reply({ error: "Official robots.txt could not be reached; extraction safely paused.", code: "ROBOTS_FETCH_UNAVAILABLE", detail: robotsFailure }, 503);
  let robotsText = "";
  if (robots.status === 200) {
    try { robotsText = await readBounded(robots, 200000); }
    catch (error) { console.warn("official_robots_read_failed", String(error)); return reply({ error: "Official robots.txt could not be read; extraction safely paused.", code: "ROBOTS_READ_FAILED" }, 503); }
  } else if (robots.status !== 404 && robots.status !== 410) {
    console.warn("official_robots_http_blocked", JSON.stringify({ host: new URL(source.base_url).hostname, status: robots.status }));
    return reply({ error: "Official robots.txt returned HTTP " + robots.status + "; extraction safely paused.", code: "ROBOTS_HTTP_BLOCKED" }, 503);
  }
  if (!robotsAllows(robotsText, new URL(review.official_url).pathname)) return reply({ error: "robots.txt disallows automated access to this page" }, 403);
  let response: Response;
  try { response = await fetch(review.official_url, { redirect: "manual", headers: { "user-agent": "TAMILAN-CAREERS official notice reader/1.0", "accept": "text/html,application/xhtml+xml" }, signal: AbortSignal.timeout(15000) }); }
  catch (error) {
    const detail = String(error).slice(0, 240);
    console.warn("official_html_fetch_failed", JSON.stringify({ host: new URL(review.official_url).hostname, reason: detail }));
    return reply({ error: "Unable to fetch official HTML notice; extraction safely paused.", code: "OFFICIAL_HTML_FETCH_FAILED", detail }, 502);
  }
  if ([301,302,303,307,308].includes(response.status)) {
    const location = response.headers.get("location"); await response.body?.cancel().catch(() => {});
    if (!location || !sameOfficialHost(new URL(location, review.official_url).toString(), source.base_url)) return reply({ error: "Unsafe HTML redirect was blocked" }, 403);
    try { response = await fetch(new URL(location, review.official_url), { redirect: "error", headers: { "user-agent": "TAMILAN-CAREERS official notice reader/1.0", "accept": "text/html,application/xhtml+xml" }, signal: AbortSignal.timeout(15000) }); }
    catch { return reply({ error: "Unable to open redirected official page" }, 502); }
  }
  if (!response.ok) {
    console.warn("official_html_http_error", JSON.stringify({ host: new URL(review.official_url).hostname, status: response.status }));
    return reply({ error: "Official page returned HTTP " + response.status, code: "OFFICIAL_HTML_HTTP_STATUS", upstream_status: response.status }, 502);
  }
  const type = (response.headers.get("content-type") || "").toLowerCase();
  if (!type.includes("text/html") && !type.includes("application/xhtml+xml")) return reply({ error: "Official URL did not return an HTML page" }, 415);
  const raw = await readBounded(response, 2 * 1024 * 1024);
  const text = htmlToText(raw);
  if (text.length < 100) return reply({ error: "Official page contains too little readable text" }, 422);
  const signals = {
    notification_reference_candidates: [...new Set((text.match(/(?:notification|advertisement|advt\.?|reference)\s*(?:no\.?|number|#)?\s*[:.-]?\s*[A-Z0-9/-]{3,30}/gi) || []).slice(0, 12))],
    date_candidates: [...new Set((text.match(/\b(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\b/g) || []).slice(0, 25))],
    vacancy_keywords_found: /vacanc|total post|number of post|posts? available/i.test(text),
    eligibility_keywords_found: /eligibility|educational qualification|essential qualification|age limit/i.test(text),
    application_keywords_found: /apply online|application fee|last date|closing date|commencement of online/i.test(text),
  };
  const now = new Date().toISOString();
  const details = { ...(review.details || {}), html_extraction: {
    extracted_at: now, source_authority: source.authority, document_url: review.official_url,
    content_type: type, extracted_characters: text.length, text, signals,
    warning: "HTML text extraction only. A Super Admin must verify all facts and the separate official Apply destination against the source page.",
  }};
  const verification = { ...(review.details?.verification || {}), ...(review.verification || {}),
    notice_document_opened: false, notification_number_verified: false, dates_verified: false,
    vacancies_verified: false, eligibility_verified: false, application_link_verified: false,
  };
  const { error: updateError } = await admin.from("government_notice_reviews").update({
    details, verification, ai_extraction_status: "completed", ai_extraction_error: null,
    ai_extracted_at: now, ai_extraction_model: "bounded-html-text-extraction-v1", updated_at: now,
  }).eq("id", review.id).in("status", ["pending","needs_edit"]).eq("ai_extraction_status", "pending");
  if (updateError) return reply({ error: "Unable to save extracted HTML text", detail: updateError.message }, 500);
  return reply({ ok: true, extracted_characters: text.length, signals, status: review.status, published: false, note: "HTML text extracted only; no facts were verified and nothing was published." });
});
