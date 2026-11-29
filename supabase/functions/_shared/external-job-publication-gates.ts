export type ExternalMarket = "indian_private" | "international" | "unknown";

type UnknownRecord = Record<string, unknown>;

const text = (value: unknown) => typeof value === "string" ? value.trim() : String(value ?? "").trim();

function safeHttpsUrl(value: unknown): URL | null {
  try {
    const url = new URL(text(value));
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host === "169.254.169.254" || host.startsWith("10.") || host.startsWith("127.") ||
      host.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) return null;
    return url;
  } catch { return null; }
}

function sameOrSubdomain(candidate: URL, source: URL): boolean {
  const candidateHost = candidate.hostname.toLowerCase();
  const sourceHost = source.hostname.toLowerCase();
  return candidateHost === sourceHost || candidateHost.endsWith("." + sourceHost);
}

export function classifyExternalMarket(source: UnknownRecord): ExternalMarket {
  const sourceType = text(source.source_type).toLowerCase();
  const country = text(source.country).toLowerCase();
  if (sourceType.startsWith("india_") || country === "india" || country === "in") return "indian_private";
  if (country && country !== "india" && country !== "in") return "international";
  return "unknown";
}

export function evaluateExternalJobPublicationGate(input: {
  source: UnknownRecord;
  candidate: UnknownRecord;
  analysis: UnknownRecord;
  verification: UnknownRecord;
}): { market: ExternalMarket; eligible: boolean; reasons: string[] } {
  const { source, candidate, analysis, verification } = input;
  const reasons: string[] = [];
  const market = classifyExternalMarket(source);
  if (market === "unknown") reasons.push("market_not_explicitly_classified");

  if (source.enabled !== true) reasons.push("registered_source_is_disabled");
  if (market === "indian_private" && text(source.source_type).toLowerCase() !== "india_company") {
    reasons.push("source_is_not_an_indian_employer_career_site");
  }
  if (market === "international" && text(source.source_type).toLowerCase() !== "foreign_company") {
    reasons.push("source_is_not_an_international_employer_career_site");
  }
  if (market === "indian_private" && !["india", "in"].includes(text(source.country).toLowerCase())) {
    reasons.push("indian_employer_country_not_confirmed");
  }

  const sourceUrl = safeHttpsUrl(source.base_url);
  const noticeUrl = safeHttpsUrl(candidate.official_url);
  if (!sourceUrl || !noticeUrl || !sameOrSubdomain(noticeUrl, sourceUrl)) {
    reasons.push("official_job_page_not_verified_on_registered_source_domain");
  }

  const fields = analysis.fields && typeof analysis.fields === "object"
    ? analysis.fields as UnknownRecord : {};
  for (const field of ["title", "company", "description", "location", "application_url"]) {
    if (!text(fields[field])) reasons.push("missing_" + field);
  }
  const countryName = text(fields.country_name);
  if (market === "indian_private" && countryName.toLowerCase() !== "india") {
    reasons.push("indian_job_country_must_be_india");
  }
  if (market === "international" && (!countryName || countryName.toLowerCase() === "india")) {
    reasons.push("international_job_country_not_explicitly_confirmed");
  }

  const validThrough = text(fields.valid_through);
  const deadline = validThrough ? new Date(validThrough + (validThrough.length === 10 ? "T23:59:59Z" : "")) : null;
  if (!deadline || Number.isNaN(deadline.getTime())) {
    reasons.push("verified_application_deadline_missing_or_invalid");
  } else if (deadline.getTime() <= Date.now()) {
    reasons.push("application_deadline_has_passed");
  }
  const datePosted = text(fields.date_posted);
  if (datePosted) {
    const posted = new Date(datePosted);
    if (Number.isNaN(posted.getTime())) reasons.push("posting_date_invalid");
    else if (posted.getTime() > Date.now() + 24 * 60 * 60 * 1000) reasons.push("posting_date_is_in_the_future");
  }

  const applyUrl = safeHttpsUrl(fields.application_url);
  if (!applyUrl) reasons.push("official_apply_url_not_valid_https");
  else if (sourceUrl && !sameOrSubdomain(applyUrl, sourceUrl) &&
    verification.apply_url_host_verified !== true) {
    reasons.push("external_apply_host_not_explicitly_verified");
  }

  if (analysis.structured !== true && fields.structured_jobposting_found !== true) {
    reasons.push("structured_job_posting_evidence_missing");
  }
  if (analysis.expired === true || analysis.status === "expired_candidate") reasons.push("job_is_expired");
  if (verification.duplicate_checked !== true) reasons.push("duplicate_check_not_completed");
  if (text(verification.duplicate_status) !== "new_candidate") reasons.push("candidate_is_duplicate_or_duplicate_status_unknown");

  const ai = verification.analysis && typeof verification.analysis === "object"
    ? (verification.analysis as UnknownRecord).ai_review as UnknownRecord | undefined : undefined;
  if (!ai || text(ai.status) !== "completed" || text(ai.authenticity_risk) !== "Low") {
    reasons.push("independent_authenticity_risk_signal_not_low");
  }

  // AI/extraction signals are never manual verification. Require explicit stored checks.
  const requiredChecks = [
    "source_identity_verified",
    "original_job_page_opened",
    "employer_identity_verified",
    "job_facts_verified",
    "eligibility_verified",
    "dates_verified",
    "official_apply_url_verified",
    "duplicate_checked",
    "authenticity_confirmed",
  ];
  for (const check of requiredChecks) {
    if (verification[check] !== true) reasons.push("manual_" + check + "_missing");
  }
  if (!text(verification.verified_by) || !text(verification.verified_at)) {
    reasons.push("manual_verifier_audit_metadata_missing");
  }

  return { market, eligible: reasons.length === 0, reasons };
}
