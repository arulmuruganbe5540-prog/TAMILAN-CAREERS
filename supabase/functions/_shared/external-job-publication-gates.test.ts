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
