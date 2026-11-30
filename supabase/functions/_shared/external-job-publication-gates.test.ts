import {
  classifyExternalMarket,
  evaluateExternalJobPublicationGate,
} from "./external-job-publication-gates.ts";

Deno.test("classifies Indian private and international markets independently", () => {
  if (classifyExternalMarket({ source_type: "india_company", country: "India" }) !== "indian_private") {
    throw new Error("India source was not classified as Indian private");
  }
  if (classifyExternalMarket({ source_type: "international_company", country: "Germany" }) !== "international") {
    throw new Error("Non-India source was not classified as international");
  }
  if (classifyExternalMarket({ source_type: "company", country: "" }) !== "unknown") {
    throw new Error("Unspecified market must remain unknown");
  }
});

Deno.test("blocks external candidates without complete independent verification", () => {
  const result = evaluateExternalJobPublicationGate({
    source: { source_type: "india_company", country: "India", base_url: "https://careers.example.com" },
    candidate: { official_url: "https://careers.example.com/jobs/123" },
    analysis: {
      structured: true, status: "ready_for_admin_review", expired: false,
      fields: {
        title: "Engineer", company: "Example", description: "Role description",
        location: "Chennai", application_url: "https://careers.example.com/apply/123",
        structured_jobposting_found: true,
      },
    },
    verification: {
      duplicate_checked: true, duplicate_status: "new_candidate",
      analysis: { ai_review: { status: "completed", authenticity_risk: "Low" } },
    },
  });
  if (result.eligible) throw new Error("Candidate must not publish without explicit manual verification");
  if (!result.reasons.some(reason => reason === "manual_source_identity_verified_missing")) {
    throw new Error("Missing manual source verification was not reported");
  }
});

Deno.test("blocks discovery portals as Apply destinations unless the host is explicitly verified", () => {
  const common = {
    source: { source_type: "india_company", country: "India", base_url: "https://careers.example.com" },
    candidate: { official_url: "https://careers.example.com/jobs/123" },
    analysis: {
      structured: true, status: "ready_for_admin_review", expired: false,
      fields: {
        title: "Engineer", company: "Example", description: "Role description",
        location: "Chennai", application_url: "https://jobs-aggregator.example/apply/123",
        structured_jobposting_found: true,
      },
    },
    verification: {
      duplicate_checked: true, duplicate_status: "new_candidate",
      analysis: { ai_review: { status: "completed", authenticity_risk: "Low" } },
    },
  };
  const result = evaluateExternalJobPublicationGate(common);
  if (!result.reasons.includes("external_apply_host_not_explicitly_verified")) {
    throw new Error("Unverified external Apply host was not blocked");
  }
});


Deno.test("allows only complete verified employer-source candidates with a future deadline", () => {
  const deadline = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const posted = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const checks = Object.fromEntries([
    "source_identity_verified", "original_job_page_opened", "employer_identity_verified",
    "job_facts_verified", "eligibility_verified", "dates_verified",
    "official_apply_url_verified", "duplicate_checked", "authenticity_confirmed",
  ].map((key) => [key, true]));
  const result = evaluateExternalJobPublicationGate({
    source: { enabled: true, source_type: "india_company", country: "India", base_url: "https://careers.example.com" },
    candidate: { official_url: "https://careers.example.com/jobs/123" },
    analysis: {
      structured: true, status: "ready_for_admin_review", expired: false,
      fields: {
        title: "Engineer", company: "Example", description: "A verified engineering role with detailed responsibilities and required skills.",
        location: "Chennai", country_name: "India", application_url: "https://careers.example.com/apply/123",
        date_posted: posted, valid_through: deadline, structured_jobposting_found: true,
      },
    },
    verification: {
      ...checks, duplicate_status: "new_candidate", verified_by: "00000000-0000-0000-0000-000000000001",
      verified_at: new Date().toISOString(),
      analysis: { ai_review: { status: "completed", authenticity_risk: "Low" } },
    },
  });
  if (!result.eligible) throw new Error("Complete employer candidate should pass: " + result.reasons.join(", "));
});

Deno.test("blocks job boards and disabled sources from automatic publication", () => {
  const result = evaluateExternalJobPublicationGate({
    source: { enabled: true, source_type: "india_job_board", country: "India", base_url: "https://jobs.example.com" },
    candidate: { official_url: "https://jobs.example.com/jobs/123" },
    analysis: { structured: true, fields: { title: "Engineer", company: "Example", description: "Role", location: "Chennai", country_name: "India", application_url: "https://jobs.example.com/apply", valid_through: "2099-01-01" } },
    verification: { duplicate_checked: true, duplicate_status: "new_candidate", verified_by: "admin", verified_at: "now", analysis: { ai_review: { status: "completed", authenticity_risk: "Low" } } },
  });
  if (!result.reasons.includes("source_is_not_an_indian_employer_career_site")) {
    throw new Error("Indian job board must never auto-publish");
  }
});

Deno.test("blocks expired jobs and international jobs without an explicit destination country", () => {
  const base = {
    source: { enabled: true, source_type: "foreign_company", country: "Global", base_url: "https://careers.example.com" },
    candidate: { official_url: "https://careers.example.com/jobs/123" },
    analysis: { structured: true, fields: { title: "Engineer", company: "Example", description: "Role description", location: "Remote", application_url: "https://careers.example.com/apply", valid_through: "2000-01-01" } },
    verification: { duplicate_checked: true, duplicate_status: "new_candidate", verified_by: "admin", verified_at: "now", analysis: { ai_review: { status: "completed", authenticity_risk: "Low" } } },
  };
  const result = evaluateExternalJobPublicationGate(base);
  if (!result.reasons.includes("international_job_country_not_explicitly_confirmed")) {
    throw new Error("International country must be explicitly confirmed");
  }
  if (!result.reasons.includes("application_deadline_has_passed")) {
    throw new Error("Expired job must be blocked");
  }
});
