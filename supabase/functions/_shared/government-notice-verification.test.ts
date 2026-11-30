import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { evaluateGovernmentNoticeVerification } from "./government-notice-verification.ts";

const source = { id: "src-1", enabled: true, base_url: "https://recruitment.example.gov.in", authority: "Recruitment Board", scope: "state", state: "Tamil Nadu" };
const review = {
  source_id: "src-1", title: "Recruitment Notification 2026",
  official_url: "https://recruitment.example.gov.in/notice.pdf",
  status: "pending", ai_extraction_status: "completed",
  details: { pdf_extraction: { text: "x".repeat(500), signals: { vacancies: true } } },
  verification: {
    notice_document_opened: true, notification_number_verified: true, dates_verified: true,
    vacancies_verified: true, eligibility_verified: true, application_link_verified: true,
    verified_official_apply_url: "https://apply.example.gov.in/form", apply_url_host_verified: true,
    duplicate_checked: true, duplicate_status: "no_exact_duplicate_found", authenticity_risk: "low",
  },
};

Deno.test("allows a notice only when every explicit verification field is present", () => {
  assertEquals(evaluateGovernmentNoticeVerification(review, source).ready, true);
});

Deno.test("AI extraction signals alone never satisfy manual fact verification", () => {
  const result = evaluateGovernmentNoticeVerification({
    ...review,
    verification: { duplicate_checked: false },
  }, source);
  assertEquals(result.ready, false);
  assertEquals(result.reasons.includes("vacancy count has not been verified against the official notice"), true);
  assertEquals(result.reasons.includes("eligibility/qualification has not been verified against the official notice"), true);
});

Deno.test("rejects an Apply host that has not been independently verified", () => {
  const result = evaluateGovernmentNoticeVerification({
    ...review,
    verification: { ...review.verification, verified_official_apply_url: "https://recruitment.example.gov.in.attacker.test/apply", apply_url_host_verified: false },
  }, source);
  assertEquals(result.ready, false);
  assertEquals(result.evidence.officialApplyUrlPresent, false);
});

Deno.test("rejects disabled, mismatched, and non-HTTPS sources", () => {
  assertEquals(evaluateGovernmentNoticeVerification(review, { ...source, enabled: false }).ready, false);
  assertEquals(evaluateGovernmentNoticeVerification(review, { ...source, id: "other" }).ready, false);
  assertEquals(evaluateGovernmentNoticeVerification({ ...review, official_url: "http://recruitment.example.gov.in/notice.pdf" }, source).ready, false);
});

Deno.test("accepts extracted official HTML text when all manual checks pass", () => {
  const htmlReview = {
    ...review,
    official_url: "https://recruitment.example.gov.in/notice",
    details: { html_extraction: { text: "x".repeat(500) } },
  };
  assertEquals(evaluateGovernmentNoticeVerification(htmlReview, source).ready, true);
});
