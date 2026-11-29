import { createClient } from "npm:@supabase/supabase-js@2";
import { evaluateGovernmentNoticeVerification } from "../_shared/government-notice-verification.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://tamilancareers.in",
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" },
});
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function normalize(value: string) {
  return value.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}
function validHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try { const u = new URL(value); return u.protocol === "https:" && !u.username && !u.password; }
  catch { return false; }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return reply({ error: "Super Admin login required" }, 401);
  const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return reply({ error: "Server configuration missing" }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: userError } = await admin.auth.getUser(token);
  if (userError || !user) return reply({ error: "Valid authenticated session required" }, 401);
  const { data: roles, error: roleError } = await admin.from("user_roles").select("role").eq("user_id", user.id);
  if (roleError || !roles?.some((r) => r.role === "super_admin")) return reply({ error: "Super Admin permission required" }, 403);
  let claims: Record<string, unknown>;
  try {
    const part = token.split(".")[1];
    if (!part) throw new Error("Missing JWT payload");
    const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
    claims = JSON.parse(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)));
  } catch { return reply({ error: "Unable to verify MFA assurance" }, 401); }
  if (claims.aal !== "aal2") return reply({ error: "Super Admin MFA verification (aal2) is required" }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ error: "Valid JSON body required" }, 400); }
  const reviewId = typeof body.review_id === "string" ? body.review_id : "";
  if (!/^[0-9a-f-]{36}$/i.test(reviewId)) return reply({ error: "Valid review_id required" }, 400);
  const facts = body.facts && typeof body.facts === "object" ? body.facts as Record<string, unknown> : {};
  const confirmations = body.confirmations && typeof body.confirmations === "object"
    ? body.confirmations as Record<string, unknown> : {};
  const requiredConfirmations = ["notice_opened", "notification_reference_checked", "dates_checked", "vacancies_checked", "eligibility_checked", "apply_destination_checked", "duplicate_checked", "authenticity_checked"];
  const missing = requiredConfirmations.filter((key) => confirmations[key] !== true);
  if (missing.length) return reply({ error: "Every official-notice verification confirmation is required", missing_confirmations: missing }, 400);

  const noticeReference = typeof facts.notice_reference === "string" ? facts.notice_reference.trim().slice(0, 120) : "";
  const noticeDate = facts.notice_date === null ? null : facts.notice_date;
  const applicationStart = facts.application_start === null ? null : facts.application_start;
  const applicationEnd = facts.application_end === null ? null : facts.application_end;
  const vacancies = facts.vacancies === null ? null : facts.vacancies;
  const eligibility = typeof facts.eligibility_summary === "string" ? facts.eligibility_summary.trim().slice(0, 12000) : "";
  const applyUrl = facts.official_apply_url;
  const publicDescription = typeof facts.public_description === "string" ? facts.public_description.trim().slice(0, 16000) : "";
  const tamilPublicListing = facts.tamil_public_listing && typeof facts.tamil_public_listing === "object" ? facts.tamil_public_listing as Record<string, unknown> : {};
  if (!noticeReference || (noticeDate !== null && !validDate(noticeDate)) ||
      (applicationStart !== null && !validDate(applicationStart)) ||
      (applicationEnd !== null && !validDate(applicationEnd)) ||
      (applicationStart && applicationEnd && applicationEnd < applicationStart) ||
      (vacancies !== null && (!Number.isInteger(vacancies) || Number(vacancies) < 0 || Number(vacancies) > 1000000)) ||
      eligibility.length < 20 || !validHttpsUrl(applyUrl)) {
    return reply({ error: "Verified notice facts are incomplete or invalid. Use YYYY-MM-DD dates and an HTTPS Apply URL." }, 400);
  }
  if (applicationStart && applicationEnd && applicationEnd < new Date().toISOString().slice(0, 10)) {
    return reply({ error: "This notice is already expired and cannot be marked ready for publication." }, 409);
  }

  const { data: review, error: reviewError } = await admin.from("government_notice_reviews")
    .select("id,source_id,title,official_url,details,verification,status,ai_extraction_status")
    .eq("id", reviewId).maybeSingle();
  if (reviewError || !review) return reply({ error: "Notice review record not found" }, 404);
  if (review.status !== "pending") return reply({ error: "Only pending notice records can be verified" }, 409);
  const { data: source, error: sourceError } = await admin.from("government_notice_sources")
    .select("id,authority,scope,state,base_url,enabled").eq("id", review.source_id).maybeSingle();
  if (sourceError || !source || source.enabled !== true) return reply({ error: "Registered official source is missing or disabled" }, 409);
  try {
    const noticeUrl = new URL(review.official_url), base = new URL(source.base_url);
    if (noticeUrl.protocol !== "https:" || !(noticeUrl.hostname === base.hostname || noticeUrl.hostname.endsWith("." + base.hostname))) {
      return reply({ error: "Notice URL does not match the registered official source host" }, 403);
    }
  } catch { return reply({ error: "Official notice URL is invalid" }, 400); }

  const [reviewDuplicates, jobs] = await Promise.all([
    admin.from("government_notice_reviews").select("id,title,official_url,notice_reference").neq("id", reviewId).limit(5000),
    admin.from("government_jobs").select("id,job_title,official_notification_url,notification_number").limit(5000),
  ]);
  if (reviewDuplicates.error || jobs.error) return reply({ error: "Duplicate check could not be completed" }, 500);
  const candidateTitle = normalize(review.title || "");
  const candidateUrl = review.official_url;
  const allExisting = [
    ...(reviewDuplicates.data || []).map((row: any) => ({ id: row.id, title: row.title, url: row.official_url, reference: row.notice_reference })),
    ...(jobs.data || []).map((row: any) => ({ id: row.id, title: row.job_title, url: row.official_notification_url, reference: row.notification_number })),
  ];
  const exactDuplicate = allExisting.some((row: any) => row.url && normalize(row.url) === normalize(candidateUrl));
  if (exactDuplicate) return reply({ error: "The same official notice URL already exists. Verification is blocked.", duplicate: true }, 409);
  const possibleDuplicates = allExisting.filter((row: any) =>
    (row.title && normalize(row.title) === candidateTitle) ||
    (noticeReference && row.reference && normalize(row.reference) === normalize(noticeReference))
  );
  const manuallyDistinct = facts.duplicate_status === "manually_confirmed_distinct";
  if (possibleDuplicates.length && !manuallyDistinct) {
    return reply({
      error: "Similar title or notification reference found. Inspect these records and set duplicate_status to manually_confirmed_distinct only if the recruitment is genuinely different.",
      possible_duplicates: possibleDuplicates.slice(0, 20).map((row: any) => ({ id: row.id, title: row.title, reference: row.reference })),
    }, 409);
  }

  const isTamilNaduState = source.scope.toLowerCase() === "state" && (source.state || "").toLowerCase() === "tamil nadu";
  const tamilTitle = typeof tamilPublicListing.title === "string" ? tamilPublicListing.title.trim().slice(0, 300) : "";
  const tamilDescription = typeof tamilPublicListing.description === "string" ? tamilPublicListing.description.trim().slice(0, 16000) : "";
  if (isTamilNaduState ? (tamilTitle.length < 5 || tamilDescription.length < 40) : publicDescription.length < 40) {
    return reply({ error: isTamilNaduState ? "Provide the Tamil public job title and description before verification." : "Provide a public job description before verification." }, 400);
  }
  const existingDetails = review.details && typeof review.details === "object" ? review.details : {};
  const existingPdf = existingDetails.pdf_extraction && typeof existingDetails.pdf_extraction === "object" ? existingDetails.pdf_extraction as Record<string, unknown> : {};
  const existingHtml = existingDetails.html_extraction && typeof existingDetails.html_extraction === "object" ? existingDetails.html_extraction as Record<string, unknown> : {};
  const originalSourceContent = typeof facts.original_source_content === "string" ? facts.original_source_content.trim().slice(0, 100000) : String(existingPdf.text || existingHtml.text || "").slice(0, 100000);
  if (originalSourceContent.trim().length < 100) return reply({ error: "Original official notice text could not be preserved." }, 409);
  const existingVerification = review.verification && typeof review.verification === "object" ? review.verification : {};
  const now = new Date().toISOString();
  const details = {
    ...existingDetails,
    verified_notice_facts: {
      notice_reference: noticeReference, notice_date: noticeDate,
      application_start: applicationStart, application_end: applicationEnd,
      vacancies, eligibility_summary: eligibility,
      official_apply_url: applyUrl,
      public_title: isTamilNaduState ? tamilTitle : (typeof facts.public_title === "string" ? facts.public_title.trim().slice(0, 300) : review.title),
      public_description: isTamilNaduState ? tamilDescription : publicDescription,
      tamil_public_listing: isTamilNaduState ? { title: tamilTitle, description: tamilDescription } : null,
      original_source_content: originalSourceContent,
      qualification_tags: Array.isArray(facts.qualification_tags)
        ? facts.qualification_tags.filter((tag: unknown) => typeof tag === "string" && ["8th", "10th", "12th", "ITI", "Diploma", "Degree"].includes(tag)).slice(0, 6)
        : [],
      apply_destination_host_checked_by_super_admin: true,
      verified_at: now, verified_by: user.id,
      original_notice_url: review.official_url,
    },
  };
  const verification = {
    ...existingVerification,
    notice_document_opened: true,
    notification_number_verified: true,
    dates_verified: true,
    vacancies_verified: vacancies !== null,
    eligibility_verified: true,
    application_link_verified: true,
    verified_official_apply_url: applyUrl,
    apply_url_host_verified: true,
    duplicate_checked: true,
    duplicate_status: possibleDuplicates.length ? "manually_confirmed_distinct" : "no_exact_duplicate_found",
    authenticity_risk: "low",
    verified_by: user.id,
    verified_at: now,
  };
  const proposed = { ...review, details, verification, ai_extraction_status: review.ai_extraction_status };
  const readiness = evaluateGovernmentNoticeVerification(proposed, source);
  if (!readiness.ready) return reply({ error: "Verification gate did not pass", reasons: readiness.reasons }, 409);
  const update: Record<string, unknown> = {
    notice_reference: noticeReference,
    notice_date: noticeDate,
    application_start: applicationStart,
    application_end: applicationEnd,
    vacancies,
    eligibility_summary: eligibility,
    details,
    verification,
    verification_method: "super_admin_official_notice_check",
    verified_at: now,
    verified_by: user.id,
    updated_at: now,
  };
  const { error: updateError } = await admin.from("government_notice_reviews").update(update).eq("id", reviewId).eq("status", "pending");
  if (updateError) return reply({ error: "Unable to save verification evidence", detail: updateError.message }, 500);
  return reply({ ok: true, review_id: reviewId, verification_ready: true, published: false, note: "Official facts are verified and saved. This endpoint does not publish jobs." });
});
