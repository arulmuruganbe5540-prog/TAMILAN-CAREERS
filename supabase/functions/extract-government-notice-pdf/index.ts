import { createClient } from "npm:@supabase/supabase-js@2";
import { isModuleEnabled, loadModuleControlSnapshot } from "../_shared/mangai-module-control.ts";
import * as pdfjs from "npm:pdfjs-dist@4.10.38/legacy/build/pdf.mjs";

const cors = {
  "Access-Control-Allow-Origin": "https://tamilancareers.in",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-cron-timestamp, x-cron-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" },
});
function safeSameHost(candidate: string, base: string) {
  try {
    const a = new URL(candidate), b = new URL(base);
    return a.protocol === "https:" && (a.hostname === b.hostname || a.hostname.endsWith("." + b.hostname));
  } catch { return false; }
}
function robotsAllows(text: string, pathname: string) {
  let active = false;
  const blocked: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim();
    if (!line) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();
    if (key === "user-agent") active = value === "*" || /tamilan-careers/i.test(value);
    else if (active && key === "disallow" && value) blocked.push(value);
  }
  return !blocked.some(rule => rule === "/" || pathname.startsWith(rule));
}
async function readRobots(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let total = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = 200000 - total;
      if (value.byteLength > remaining) {
        text += decoder.decode(value.subarray(0, remaining), { stream: true });
        await reader.cancel().catch(() => {});
        break;
      }
      total += value.byteLength;
      text += decoder.decode(value, { stream: true });
    }
  } finally { text += decoder.decode(); reader.releaseLock(); }
  return text;
}

async function readBounded(response: Response, max: number) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("PDF response body is unavailable");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) { await reader.cancel().catch(() => {}); throw new Error("PDF exceeds the 6 MB size limit"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return reply({ error: "Server configuration missing" }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const cronTimestamp = req.headers.get("x-cron-timestamp") || "";
  const cronSignature = req.headers.get("x-cron-signature") || "";
  let cronAuthorized = false;
  if (cronTimestamp && cronSignature) {
    const { data: valid, error } = await admin.rpc("tc_verify_job_source_scan_signature", {
      p_timestamp: cronTimestamp, p_signature: cronSignature,
    });
    cronAuthorized = !error && valid === true;
  }
  if (!cronAuthorized) {
    if (!token) return reply({ error: "Login required" }, 401);
    const { data: { user }, error: userError } = await admin.auth.getUser(token);
    if (userError || !user) return reply({ error: "Valid authenticated session required" }, 401);
    const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", user.id);
    if (!roles?.some((r) => r.role === "super_admin")) return reply({ error: "Super Admin permission required" }, 403);
    let claims: Record<string, unknown>;
    try {
      const part = token.split(".")[1];
      if (!part) throw new Error("Missing JWT payload");
      const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
      const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
      claims = JSON.parse(atob(padded));
    } catch {
      return reply({ error: "Unable to verify authentication assurance level" }, 401);
    }
    if (claims.aal !== "aal2") return reply({ error: "Super Admin MFA verification (aal2) is required" }, 403);
  }
  const moduleControls = await loadModuleControlSnapshot(admin, ["global_automation","government_jobs"]);
  if (!moduleControls.ok) return reply({ error: "Government automation control state is unavailable; PDF extraction stopped safely." }, 503);
  if (!isModuleEnabled(moduleControls, "government_jobs")) return reply({ ok: true, paused: true, extracted: false, note: "Government job automation is paused by the Owner. No PDF was extracted." }, 423);
  let body: { review_id?: string };
  try { body = await req.json(); } catch { return reply({ error: "A valid JSON body is required" }, 400); }
  if (!body.review_id || !/^[0-9a-f-]{36}$/i.test(body.review_id)) return reply({ error: "review_id is required" }, 400);

  const { data: review, error: reviewError } = await admin.from("government_notice_reviews")
    .select("id,source_id,title,official_url,details,verification,status,ai_extraction_status").eq("id", body.review_id).maybeSingle();
  if (reviewError || !review) return reply({ error: "Notice review record was not found" }, 404);
  if (!["pending","needs_edit"].includes(review.status) || review.ai_extraction_status !== "pending") return reply({ error: "PDF extraction is allowed only for unprocessed pending or needs-edit notices" }, 409);
  const { data: source } = await admin.from("government_notice_sources")
    .select("base_url,authority").eq("id", review.source_id).maybeSingle();
  if (!source || !safeSameHost(review.official_url, source.base_url)) return reply({ error: "Official source domain does not match" }, 403);

  const docUrl = review.official_url;
  const isPdfUrl = (() => {
    try {
      const parsed = new URL(docUrl);
      return /\.pdf$/i.test(parsed.pathname) || [...parsed.searchParams.values()].some((value) => /\.pdf$/i.test(value));
    } catch {
      return /\.pdf(?:$|[?#&])/i.test(docUrl);
    }
  })();
  if (!isPdfUrl) return reply({ error: "This link is not a PDF file. Locate the official PDF link first." }, 415);
  const robotsUrl = new URL("/robots.txt", source.base_url).toString();
  let robotsResponse: Response;
  try { robotsResponse = await fetch(robotsUrl, { redirect: "error", signal: AbortSignal.timeout(8000) }); }
  catch { return reply({ error: "Unable to verify the official source robots.txt rules" }, 502); }
  let robotsText = "";
  if (robotsResponse.status === 200) robotsText = await readRobots(robotsResponse);
  else if (robotsResponse.status !== 404 && robotsResponse.status !== 410) {
    return reply({ error: "Official source robots.txt could not be checked" }, 502);
  }
  if (!robotsAllows(robotsText, new URL(docUrl).pathname)) {
    return reply({ error: "robots.txt disallows automated access to this PDF" }, 403);
  }
  let response: Response;
  try {
    response = await fetch(docUrl, { redirect: "manual", headers: { "user-agent": "TAMILAN-CAREERS official notice PDF reader/1.0" }, signal: AbortSignal.timeout(15000) });
  } catch { return reply({ error: "Unable to download the PDF from the official website" }, 502); }
  if ([301,302,303,307,308].includes(response.status)) {
    const loc = response.headers.get("location"); await response.body?.cancel().catch(() => {});
    if (!loc || !safeSameHost(new URL(loc, docUrl).toString(), source.base_url)) return reply({ error: "Unsafe PDF redirect was blocked" }, 403);
    try { response = await fetch(new URL(loc, docUrl), { redirect: "error", headers: { "user-agent": "TAMILAN-CAREERS official notice PDF reader/1.0" }, signal: AbortSignal.timeout(15000) }); }
    catch { return reply({ error: "Unable to open the redirected PDF URL" }, 502); }
  }
  if (!response.ok) return reply({ error: "PDF HTTP status " + response.status }, 502);
  const bytes = await readBounded(response, 6 * 1024 * 1024);
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") return reply({ error: "Downloaded file is not a valid PDF" }, 415);

  let pdf: any;
  try {
    pdf = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise;
  } catch (e) {
    return reply({ error: "Unable to extract PDF text; the document may be a scanned image PDF", detail: String(e).slice(0, 180) }, 422);
  }
  const pageCount = Math.min(pdf.numPages, 30);
  const pages: string[] = [];
  let fullText = "";
  for (let i = 1; i <= pageCount; i++) {
    try {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const text = content.items.map((x: any) => typeof x.str === "string" ? x.str : "").join(" ").replace(/\s+/g, " ").trim();
      pages.push(text);
      fullText += (fullText ? "\n\n" : "") + "[Page " + i + "]\n" + text;
      if (fullText.length >= 60000) { fullText = fullText.slice(0, 60000); break; }
    } catch { pages.push(""); }
  }
  const normalized = fullText.toLowerCase();
  const extractedSignals = {
    notification_number_candidates: [...new Set((fullText.match(/(?:notification|advertisement|advt\.?|\bno\.?|reference)\s*(?:no\.?|number|#)?\s*[:.-]?\s*[A-Z0-9/-]{3,30}/gi) || []).slice(0, 12))],
    date_candidates: [...new Set((fullText.match(/\b(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{1,2}\s+[A-Za-z]{3,9},?\s+\d{4})\b/g) || []).slice(0, 30))],
    vacancy_keywords_found: /vacanc|post[s]?\s*available|total post|number of post/i.test(normalized),
    eligibility_keywords_found: /eligibility|educational qualification|essential qualification|age limit/i.test(normalized),
    application_keywords_found: /apply online|application fee|last date|closing date|commencement of online/i.test(normalized),
  };
  const details = {
    ...(review.details || {}),
    pdf_extraction: {
      extracted_at: new Date().toISOString(),
      source_authority: source.authority,
      document_url: docUrl,
      page_count_total: pdf.numPages,
      pages_read: pageCount,
      truncated: pdf.numPages > pageCount || fullText.length >= 60000,
      text: fullText,
      signals: extractedSignals,
      warning: "This is text extraction only. Dates, eligibility, vacancies and notification number must still be verified by a human against the official PDF.",
    },
  };
  const verification = {
    ...(review.verification || {}),
    pdf_downloaded: true,
    pdf_text_extracted: fullText.trim().length > 0,
    notification_number_verified: false,
    dates_verified: false,
    vacancies_verified: false,
    eligibility_verified: false,
    application_link_verified: false,
  };
  const { error: updateError } = await admin.from("government_notice_reviews").update({
    details, verification, ai_extraction_status: "completed", ai_extraction_error: null, ai_extracted_at: new Date().toISOString(),
    ai_extraction_model: "pdfjs-text-extraction-v1", updated_at: new Date().toISOString(),
  }).eq("id", review.id).in("status", ["pending","needs_edit"]).eq("ai_extraction_status", "pending");
  if (updateError) return reply({ error: "Unable to save extracted PDF text", detail: updateError.message }, 500);
  return reply({ ok: true, title: review.title, pages_read: pageCount, total_pages: pdf.numPages, extracted_characters: fullText.length, signals: extractedSignals, status: review.status, published: false, note: "PDF text was extracted only; the facts have not been verified." });
});