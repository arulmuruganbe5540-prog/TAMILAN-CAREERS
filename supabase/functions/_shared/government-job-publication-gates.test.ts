import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { evaluateGovernmentPublicationGate, type GovernmentPublicationReview, type GovernmentPublicationSource } from "./government-job-publication-gates.ts";
const source: GovernmentPublicationSource = { id:"tnpsc", enabled:true, authority:"TNPSC", scope:"state", state:"Tamil Nadu", base_url:"https://tnpsc.gov.in/" };
const review: GovernmentPublicationReview = {
  id:"00000000-0000-4000-8000-000000000001", source_id:"tnpsc", title:"Group IV Recruitment", official_url:"https://tnpsc.gov.in/notice.pdf",
  category:"recruitment", notice_reference:"TNPSC/01/2026", notice_date:"2026-11-01", application_start:"2026-11-05",
  application_end:"2026-12-10", vacancies:100, eligibility_summary:"Degree or equivalent qualification required for this recruitment.",
  status:"pending", ai_extraction_status:"completed", verified_by:"admin-1", verified_at:"2026-11-20T10:00:00Z",
  details:{pdf_extraction:{text:"x".repeat(200)},verified_notice_facts:{
    notice_reference:"TNPSC/01/2026",notice_date:"2026-11-01",application_start:"2026-11-05",application_end:"2026-12-10",
    vacancies:100,eligibility_summary:"Degree or equivalent qualification required for this recruitment.",
    verified_by:"admin-1",verified_at:"2026-11-20T10:00:00Z",official_apply_url:"https://apply.tnpsc.gov.in/",original_source_content:"x".repeat(200),
    tamil_public_listing:{title:"குரூப் 4 தேர்வு",description:"தமிழ்நாடு அரசுப் பணியாளர் தேர்வாணையத்தின் ஆட்சேர்ப்பு அறிவிப்பு விவரங்கள்.".repeat(3)}
  }},
  verification:{notice_document_opened:true,notification_number_verified:true,dates_verified:true,vacancies_verified:true,
    eligibility_verified:true,application_link_verified:true,duplicate_checked:true,duplicate_status:"no_exact_duplicate_found",
    authenticity_risk:"low",verified_official_apply_url:"https://apply.tnpsc.gov.in/",apply_url_host_verified:true}
};
function cloneReview(): GovernmentPublicationReview {
  return JSON.parse(JSON.stringify(review)) as GovernmentPublicationReview;
}
Deno.test("verified Tamil Nadu recruitment with Tamil public content passes",()=>{
  assertEquals(evaluateGovernmentPublicationGate(cloneReview(),source,"2026-11-29").allowed,true);
});
Deno.test("AI extraction alone never passes",()=>{
  const r=cloneReview(); r.verification={}; r.verified_by=null; r.verified_at=null;
  assertEquals(evaluateGovernmentPublicationGate(r,source,"2026-11-29").allowed,false);
});
Deno.test("non-recruitment updates cannot create job records",()=>{
  const r=cloneReview(); r.category="result";
  assert(evaluateGovernmentPublicationGate(r,source,"2026-11-29").reasons.some(x=>x.includes("only recruitment")));
});
Deno.test("missing Tamil content blocks new Tamil Nadu jobs",()=>{
  const r=cloneReview();
  (r.details as Record<string, unknown>).verified_notice_facts = {
    ...((r.details as Record<string, unknown>).verified_notice_facts as Record<string, unknown>),
    tamil_public_listing:{}
  };
  assert(evaluateGovernmentPublicationGate(r,source,"2026-11-29").reasons.some(x=>x.includes("Tamil public")));
});
Deno.test("expired recruitment cannot publish",()=>{
  const r=cloneReview(); r.application_end="2026-11-28";
  (r.details as Record<string, unknown>).verified_notice_facts = {
    ...((r.details as Record<string, unknown>).verified_notice_facts as Record<string, unknown>),
    application_end:"2026-11-28"
  };
  assert(evaluateGovernmentPublicationGate(r,source,"2026-11-29").reasons.some(x=>x.includes("expired")));
});
Deno.test("wrong source host blocks publication",()=>{
  const r=cloneReview(); r.official_url="https://fake.example/notice.pdf";
  assert(evaluateGovernmentPublicationGate(r,source,"2026-11-29").reasons.some(x=>x.includes("registered official")));
});
