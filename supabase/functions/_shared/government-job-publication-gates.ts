export type GovernmentPublicationReview = {
  id: string;
  source_id: string;
  title: string;
  official_url: string;
  category: string;
  notice_reference?: string | null;
  notice_date?: string | null;
  application_start?: string | null;
  application_end?: string | null;
  vacancies?: number | null;
  eligibility_summary?: string | null;
  details?: Record<string, unknown> | null;
  verification?: Record<string, unknown> | null;
  status: string;
  ai_extraction_status: string;
  verified_by?: string | null;
  verified_at?: string | null;
};
export type GovernmentPublicationSource = {
  id: string;
  enabled: boolean;
  authority: string;
  scope: string;
  state?: string | null;
  base_url: string;
};
export type GovernmentPublicationGate = {
  allowed: boolean;
  reasons: string[];
  applicationDeadline: string | null;
  tamilNaduStateJob: boolean;
};
function isHttpsOnRegisteredHost(url: unknown, base: unknown): boolean {
  if (typeof url !== "string" || typeof base !== "string") return false;
  try {
    const candidate = new URL(url), registered = new URL(base);
    return candidate.protocol === "https:" &&
      (candidate.hostname === registered.hostname || candidate.hostname.endsWith("." + registered.hostname));
  } catch { return false; }
}
function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
/** Strictly validates stored human verification evidence; AI extraction is never proof. */
export function evaluateGovernmentPublicationGate(
  review: GovernmentPublicationReview,
  source: GovernmentPublicationSource | null,
  today = new Date().toISOString().slice(0, 10),
): GovernmentPublicationGate {
  const reasons: string[] = [];
  const verification = object(review.verification);
  const details = object(review.details);
  const facts = object(details.verified_notice_facts);
  const pdf = object(details.pdf_extraction);
  const html = object(details.html_extraction);
  const extractionText = [pdf.text, html.text].some(v => typeof v === "string" && v.trim().length >= 100);
  const deadline = review.application_end || (typeof facts.application_end === "string" ? facts.application_end : null);
  const tnState = !!source && source.scope.toLowerCase() === "state" &&
    (source.state || "").toLowerCase() === "tamil nadu";
  const tamilContent = object(facts.tamil_public_listing);
  const originalSourcePreserved = typeof facts.original_source_content === "string" &&
    facts.original_source_content.trim().length >= 100;

  if (!source || source.enabled !== true) reasons.push("registered official source is missing or disabled");
  if (!source || review.source_id !== source.id) reasons.push("review record does not match the registered source");
  if (!source || !isHttpsOnRegisteredHost(review.official_url, source.base_url)) reasons.push("notice URL is not HTTPS on the registered official source host");
  if (review.status !== "pending" || !review.verified_by || !review.verified_at) reasons.push("notice has not completed Super Admin verification");
  if (review.category !== "recruitment") reasons.push("only recruitment notices can create a Government Job listing");
  if (review.ai_extraction_status !== "completed" || !extractionText) reasons.push("official notice PDF/HTML text extraction is incomplete");
  if (review.title.trim().length < 5) reasons.push("verified job title is missing");
  if (!review.notice_reference?.trim() || facts.notice_reference !== review.notice_reference) reasons.push("notice reference is not preserved in verified evidence");
  if (!isValidDate(review.notice_date) || facts.notice_date !== review.notice_date) reasons.push("official notice date is missing or inconsistent");
  if (!isValidDate(review.application_start) || facts.application_start !== review.application_start) reasons.push("application start date is missing or inconsistent");
  if (!isValidDate(review.application_end) || facts.application_end !== review.application_end) reasons.push("application closing date is missing or inconsistent");
  if (isValidDate(review.application_end) && review.application_end < today) reasons.push("application period has expired");
  if (!Number.isInteger(review.vacancies) || (review.vacancies ?? -1) < 0 || facts.vacancies !== review.vacancies) reasons.push("vacancy count is missing or inconsistent with verified evidence");
  if (typeof review.eligibility_summary !== "string" || review.eligibility_summary.trim().length < 20 ||
      facts.eligibility_summary !== review.eligibility_summary) reasons.push("eligibility/qualification is missing or inconsistent");
  if (verification.notice_document_opened !== true) reasons.push("original notice was not explicitly opened and checked");
  for (const [key, label] of [
    ["notification_number_verified", "notification/reference number"],
    ["dates_verified", "application and notice dates"],
    ["vacancies_verified", "vacancy count"],
    ["eligibility_verified", "eligibility/qualification"],
    ["application_link_verified", "official application link"],
    ["duplicate_checked", "duplicate check"],
  ] as const) if (verification[key] !== true) reasons.push(label + " has not been manually verified");
  if (!["no_exact_duplicate_found", "manually_confirmed_distinct"].includes(String(verification.duplicate_status || ""))) reasons.push("duplicate check is not cleared");
  if (verification.authenticity_risk !== "low") reasons.push("authenticity risk is not explicitly low");
  const applyUrl = verification.verified_official_apply_url;
  if (typeof applyUrl !== "string" || !/^https:\/\//i.test(applyUrl) || verification.apply_url_host_verified !== true || facts.official_apply_url !== applyUrl) reasons.push("separately verified official Apply URL is missing or inconsistent");
  if (!review.verified_by || facts.verified_by !== review.verified_by || !review.verified_at || facts.verified_at !== review.verified_at) reasons.push("Super Admin verification audit metadata is missing or inconsistent");
  if (!tnState && (typeof facts.public_description !== "string" || facts.public_description.trim().length < 40)) reasons.push("public job description is missing");
  if (tnState) {
    if (typeof tamilContent.title !== "string" || tamilContent.title.trim().length < 5 ||
        typeof tamilContent.description !== "string" || tamilContent.description.trim().length < 40) {
      reasons.push("new Tamil Nadu State Government job is missing its Tamil public title/description");
    }
    if (!originalSourcePreserved) reasons.push("original official source content is not preserved separately");
  }
  return { allowed: reasons.length === 0, reasons, applicationDeadline: isValidDate(deadline) ? deadline : null, tamilNaduStateJob: tnState };
}
