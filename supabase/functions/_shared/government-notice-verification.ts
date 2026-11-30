export type GovernmentNoticeReview = {
  source_id?: string | null;
  title?: string | null;
  official_url?: string | null;
  details?: Record<string, unknown> | null;
  verification?: Record<string, unknown> | null;
  status?: string | null;
  ai_extraction_status?: string | null;
};
export type GovernmentNoticeSource = {
  id?: string | null;
  enabled?: boolean | null;
  base_url?: string | null;
  authority?: string | null;
  scope?: string | null;
  state?: string | null;
};
export type NoticeVerificationResult = {
  ready: boolean;
  reasons: string[];
  evidence: {
    sourceHostMatches: boolean;
    extractedTextPresent: boolean;
    officialApplyUrlPresent: boolean;
    duplicateStatus: string;
  };
};
function sameOfficialHost(candidate: unknown, base: unknown): boolean {
  if (typeof candidate !== "string" || typeof base !== "string") return false;
  try {
    const a = new URL(candidate), b = new URL(base);
    return a.protocol === "https:" && (a.hostname === b.hostname || a.hostname.endsWith("." + b.hostname));
  } catch { return false; }
}
/**
 * Computes a conservative checklist from explicitly stored verification fields.
 * PDF/AI extraction signals are discovery hints only and never count as verified facts.
 */
export function evaluateGovernmentNoticeVerification(
  review: GovernmentNoticeReview,
  source: GovernmentNoticeSource | null,
): NoticeVerificationResult {
  const reasons: string[] = [];
  const v = review.verification || {};
  const details = review.details || {};
  const pdfExtraction = details.pdf_extraction && typeof details.pdf_extraction === "object"
    ? details.pdf_extraction as Record<string, unknown> : {};
  const htmlExtraction = details.html_extraction && typeof details.html_extraction === "object"
    ? details.html_extraction as Record<string, unknown> : {};
  const extractedTextPresent = [pdfExtraction, htmlExtraction].some((item) =>
    typeof item.text === "string" && item.text.trim().length >= 100
  );
  const sourceHostMatches = !!source && sameOfficialHost(review.official_url, source.base_url);
  const applyUrl = v.verified_official_apply_url;
  const officialApplyUrlPresent = typeof applyUrl === "string" && (() => { try { return new URL(applyUrl).protocol === "https:" && v.apply_url_host_verified === true; } catch { return false; } })();
  const duplicateStatus = typeof v.duplicate_status === "string" ? v.duplicate_status : "not_checked";

  if (!source || source.enabled !== true) reasons.push("registered official source is missing or disabled");
  if (!review.source_id || review.source_id !== source?.id) reasons.push("review record does not match its registered source");
  if (!sourceHostMatches) reasons.push("notice URL is not HTTPS on the registered official source host");
  if (!review.title || review.title.trim().length < 5) reasons.push("notice title is missing");
  if (!extractedTextPresent) reasons.push("official PDF text has not been extracted or is too short");
  if (review.ai_extraction_status !== "completed") reasons.push("official notice text extraction status is not completed");
  if (v.notice_document_opened !== true) reasons.push("official notice has not been explicitly opened and checked");
  for (const [key, label] of [
    ["notification_number_verified", "notification/reference number"],
    ["dates_verified", "application and notice dates"],
    ["vacancies_verified", "vacancy count"],
    ["eligibility_verified", "eligibility/qualification"],
    ["application_link_verified", "application link"],
  ] as const) {
    if (v[key] !== true) reasons.push(label + " has not been verified against the official notice");
  }
  if (!officialApplyUrlPresent) reasons.push("separately recorded official Apply URL is missing, non-HTTPS, or its destination host was not independently verified");
  if (v.duplicate_checked !== true) reasons.push("duplicate check is incomplete");
  if (!["no_exact_duplicate_found", "manually_confirmed_distinct"].includes(duplicateStatus)) {
    reasons.push("duplicate status is not cleared");
  }
  if (v.authenticity_risk !== "low") reasons.push("authenticity risk is not explicitly low");
  if (review.status !== "pending") reasons.push("only pending review records can enter the verification queue");
  return {
    ready: reasons.length === 0,
    reasons,
    evidence: { sourceHostMatches, extractedTextPresent, officialApplyUrlPresent, duplicateStatus },
  };
}
