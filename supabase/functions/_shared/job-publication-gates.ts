export type PublicationEvidence = {
  market: "government" | "private" | "international";
  sourceEnabled: boolean;
  sourceHostVerified: boolean;
  originalNoticeOpened: boolean;
  officialApplyUrlVerified: boolean;
  titleVerified: boolean;
  employerOrAuthorityVerified: boolean;
  locationVerified: boolean;
  descriptionVerified: boolean;
  qualificationVerified: boolean;
  closingDateVerified: boolean;
  duplicateCheckCompleted: boolean;
  duplicateFound: boolean;
  authenticityRisk: "low" | "medium" | "high" | "unknown";
  parserStatus: "complete" | "partial" | "failed";
  expired: boolean;
  marketTableMatches: boolean;
  // Tamil content is mandatory only for newly discovered Tamil Nadu State Government jobs.
  isNewTamilNaduStateGovernmentJob: boolean;
  tamilContentReady: boolean;
  originalSourceContentPreserved: boolean;
};

export type PublicationGateResult = {
  allowed: boolean;
  reasons: string[];
};

/**
 * Conservative publication gate shared by the future publisher and its tests.
 * AI confidence alone is deliberately not accepted as source evidence.
 */
export function evaluatePublicationGate(e: PublicationEvidence): PublicationGateResult {
  const reasons: string[] = [];
  const required: Array<[keyof PublicationEvidence, string]> = [
    ["sourceEnabled", "source is not enabled in its market registry"],
    ["sourceHostVerified", "registered source host was not verified"],
    ["originalNoticeOpened", "original notice/job page was not opened"],
    ["officialApplyUrlVerified", "official Apply destination was not verified"],
    ["titleVerified", "job title is not source-verified"],
    ["employerOrAuthorityVerified", "employer/recruiting authority is not verified"],
    ["locationVerified", "job location/scope is not verified"],
    ["descriptionVerified", "job description is not source-verified"],
    ["qualificationVerified", "eligibility/qualification is not source-verified"],
    ["closingDateVerified", "closing date or source-confirmed no-deadline condition is missing"],
    ["duplicateCheckCompleted", "duplicate check did not complete"],
    ["marketTableMatches", "candidate does not match the destination market/table"],
  ];
  for (const [key, reason] of required) {
    if (e[key] !== true) reasons.push(reason);
  }
  if (e.duplicateFound) reasons.push("duplicate candidate detected");
  if (e.authenticityRisk !== "low") reasons.push("authenticity risk is not low");
  if (e.parserStatus !== "complete") reasons.push("source extraction is incomplete");
  if (e.expired) reasons.push("job was already expired at discovery");
  if (e.isNewTamilNaduStateGovernmentJob && !e.tamilContentReady) {
    reasons.push("new Tamil Nadu State Government listing is missing Tamil content");
  }
  if (e.isNewTamilNaduStateGovernmentJob && !e.originalSourceContentPreserved) {
    reasons.push("original source content was not preserved separately");
  }
  return { allowed: reasons.length === 0, reasons };
}
