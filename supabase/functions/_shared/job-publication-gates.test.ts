import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { evaluatePublicationGate, type PublicationEvidence } from "./job-publication-gates.ts";

const verified: PublicationEvidence = {
  market: "government",
  sourceEnabled: true,
  sourceHostVerified: true,
  originalNoticeOpened: true,
  officialApplyUrlVerified: true,
  titleVerified: true,
  employerOrAuthorityVerified: true,
  locationVerified: true,
  descriptionVerified: true,
  qualificationVerified: true,
  closingDateVerified: true,
  duplicateCheckCompleted: true,
  duplicateFound: false,
  authenticityRisk: "low",
  parserStatus: "complete",
  expired: false,
  marketTableMatches: true,
  isNewTamilNaduStateGovernmentJob: false,
  tamilContentReady: false,
  originalSourceContentPreserved: false,
};

Deno.test("allows only a fully verified new candidate", () => {
  assertEquals(evaluatePublicationGate(verified), { allowed: true, reasons: [] });
});

Deno.test("blocks unverified Apply URL, duplicates, and uncertain authenticity", () => {
  const result = evaluatePublicationGate({
    ...verified,
    officialApplyUrlVerified: false,
    duplicateFound: true,
    authenticityRisk: "unknown",
  });
  assertEquals(result.allowed, false);
  assertEquals(result.reasons.length, 3);
});

Deno.test("requires Tamil only for new Tamil Nadu State Government jobs", () => {
  const result = evaluatePublicationGate({
    ...verified,
    isNewTamilNaduStateGovernmentJob: true,
    tamilContentReady: false,
    originalSourceContentPreserved: false,
  });
  assertEquals(result.allowed, false);
  assertEquals(result.reasons.length, 2);
});

Deno.test("blocks expired, incomplete, and cross-market candidates", () => {
  const result = evaluatePublicationGate({
    ...verified,
    expired: true,
    parserStatus: "partial",
    marketTableMatches: false,
  });
  assertEquals(result.allowed, false);
  assertEquals(result.reasons.length, 3);
});
