import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { relative, resolve } from "node:path";

const root = process.cwd();
const read = (file) => {
  const path = resolve(root, file);
  assert.ok(existsSync(path), `Required page/file is missing: ${file}`);
  return readFileSync(path, "utf8");
};
const includes = (source, pattern, message) => assert.match(source, pattern, message);

test("core public and account pages exist and use English mobile document settings", () => {
  const pages = [
    "index.html",
    "auth.html",
    "job-seeker-auth.html",
    "employer-auth.html",
    "private-jobs.html",
    "international-jobs.html",
    "apply-private-job.html",
    "apply-international-job.html",
    "company-job-portal.html",
    "super-admin-login.html",
    "mangai-control-center.html",
  ];
  for (const file of pages) {
    const html = read(file);
    includes(html, /<!doctype html>/i, `${file}: HTML doctype missing`);
    includes(html, /<html[^>]*lang=["']en["']/i, `${file}: visible UI document language must be English`);
    includes(html, /<meta[^>]*name=["']viewport["'][^>]*content=["'][^"']*width=device-width/i, `${file}: mobile viewport missing`);
  }
});

test("student and employer authentication keep separate login and registration forms", () => {
  const student = read("job-seeker-auth.html");
  const employer = read("employer-auth.html");
  for (const [name, html] of [["student", student], ["employer", employer]]) {
    includes(html, /id=["']loginForm["']/, `${name}: login form missing`);
    includes(html, /id=["']registerForm["']/, `${name}: registration form missing`);
    includes(html, /id=["']loginPassword["']/, `${name}: login password input missing`);
    includes(html, /id=["']registerPassword["']/, `${name}: registration password input missing`);
    includes(html, /id=["']confirmPassword["']/, `${name}: password confirmation missing`);
  }
  includes(student, /employer-auth\.html/, "Student authentication should link to employer authentication");
  includes(employer, /job-seeker-auth\.html/, "Employer authentication should link to student authentication");
});

test("private and international job listings use distinct market modes and database tables", () => {
  const privatePage = read("private-jobs.html");
  const internationalPage = read("international-jobs.html");
  includes(privatePage, /const\s+kind\s*=\s*['"]private['"]\s*,\s*intl\s*=\s*false/, "Private listing must explicitly use private mode");
  includes(internationalPage, /const\s+kind\s*=\s*['"]international['"]\s*,\s*intl\s*=\s*true/, "International listing must explicitly use international mode");
  for (const html of [privatePage, internationalPage]) {
    includes(html, /db\.from\(intl\s*\?\s*['"]international_jobs['"]\s*:\s*['"]private_jobs['"]\)/, "Listing must select the table for its explicit market mode");
    includes(html, /PAGE_SIZE\s*=\s*10/, "Listing page size should remain 10");
  }
});

test("job applications remain separated by market and application table", () => {
  const privateApply = read("apply-private-job.html");
  const internationalApply = read("apply-international-job.html");
  includes(privateApply, /private_jobs/, "Private application must load a private job");
  includes(privateApply, /private_job_applications/, "Private application must write to its own application table");
  assert.doesNotMatch(privateApply, /international_job_applications/, "Private application must not write to international applications");
  includes(internationalApply, /international_jobs/, "International application must load an international job");
  includes(internationalApply, /international_job_applications/, "International application must write to its own application table");
  assert.doesNotMatch(internationalApply, /private_job_applications/, "International application must not write to private applications");
  includes(privateApply, /id=["']applyForm["']/, "Private application form missing");
  includes(internationalApply, /id=["']applyForm["']/, "International application form missing");
});

test("company verification and posting gates are separate for Indian private and international markets", () => {
  const portal = read("company-job-portal.html");
  for (const id of ["companyProfileForm", "verificationForm", "privateForm", "internationalForm"]) {
    includes(portal, new RegExp(`id=["']${id}["']`), `Company portal form missing: ${id}`);
  }
  includes(portal, /private_jobs_verification_status\s*!==\s*['"]verified['"]/, "Private posting must require private-market verification");
  includes(portal, /international_jobs_verification_status\s*!==\s*['"]verified['"]/, "International posting must require international-market verification");
  includes(portal, /sb\.from\(['"]job_posting_drafts['"]\)\.insert/, "Private job posting must first enter the review draft queue");
  includes(portal, /tc_submit_company_job_draft_for_review/, "Private job draft must be sent through the review RPC");
  includes(portal, /countryName:\s*['"]India['"]/, "Private job draft must be marked for India");
  includes(portal, /sb\.from\(['"]international_jobs['"]\)\.insert/, "International posting must use international_jobs");
  includes(portal, /company_verification_requests/, "Company verification history must be checked");
});

test("Master Control exposes only MFA-gated Owner pause controls and keeps privileged keys out of browser code", () => {
  const page = read("mangai-control-center.html");
  includes(page, /auth\.getUser\(\)/, "Owner session check missing");
  includes(page, /user_roles/, "Existing Super Admin role check missing");
  includes(page, /mangai-control-api/, "Control API connection path missing");
  includes(page, /ownerAal2/, "AAL2 UI gate missing");
  includes(page, /pause_module/, "Pause action is not wired to the Control API");
  includes(page, /resume_module/, "Resume action is not wired to the Control API");
  includes(page, /global_automation/, "Global pause control missing");
  assert.doesNotMatch(page, /SUPABASE_SERVICE_ROLE_KEY|service_role/i, "Privileged service-role credential/reference must not be in browser page");
  assert.doesNotMatch(page, /\.from\([^)]*\)\.(?:insert|update|delete)\(/i, "Browser page must not write directly to database tables");
  includes(page, /productionDeploymentEnabled/, "Production deployment state should be displayed");
});

test("public homepage does not expose the private Mangai control workspace or API", () => {
  const home = read("index.html");
  assert.doesNotMatch(home, /mangai-control-center\.html|mangai-control-api/, "Private control internals must not be linked from the public homepage");
});


test("private and international source inbox requires MFA and records evidence without publishing", () => {
  const inbox = read("super-admin-job-source-inbox.html");
  includes(inbox, /<html[^>]*lang=["']en["']/i, "Admin review UI must use English document language");
  includes(inbox, /getAuthenticatorAssuranceLevel\(\)/, "Super Admin review page must check MFA assurance");
  includes(inbox, /currentLevel\s*!==\s*['"]aal2['"]/, "Super Admin review page must require AAL2");
  includes(inbox, /data-folder=["']india["']/, "Separate Indian Private review folder missing");
  includes(inbox, /data-folder=["']international["']/, "Separate International review folder missing");
  includes(inbox, /externalGateReasons\(/, "Publication gate reasons must be evaluated in the review UI");
  includes(inbox, /reviewApplyUrl/, "Admin must verify and record the official Apply URL separately");
  includes(inbox, /saveCandidateReview/, "Evidence checklist save workflow missing");
  includes(inbox, /publication_allowed:false/, "Verification must not enable publication");
  assert.doesNotMatch(inbox, /private_jobs['"]\)\.insert|international_jobs['"]\)\.insert/, "Source review UI must not publish or create public jobs");
});


test("verified external publisher is preview-first, AAL2 protected and market-separated", () => {
  const publisher = read("supabase/functions/publish-verified-external-job-candidates/index.ts");
  const migration = read("supabase/migrations/20261129200000_verified_external_job_publisher.sql");
  const config = read("supabase/config.toml");
  includes(publisher, /body\.publish === true/, "Publisher must require explicit publish=true");
  includes(publisher, /currentLevel === ["']aal2["']/, "Publisher must require AAL2 for Super Admin");
  includes(publisher, /tc_verify_job_source_scan_signature/, "Publisher must validate signed scheduler requests");
  includes(publisher, /tc_get_external_job_candidate_queue_page/, "Publisher must read candidates through the durable paginated queue");
  includes(migration, /where c\.status = 'verified'/, "Durable external queue must filter to verified candidates");
  includes(migration, /v_candidate\.status <> 'verified'/, "Database publisher must independently require verified status");
  includes(migration, /private_jobs/, "Indian Private destination missing");
  includes(migration, /international_jobs/, "International destination missing");
  includes(migration, /for update/i, "Publisher must lock candidate rows for idempotency");
  includes(migration, /revoke all on function public\.tc_publish_verified_external_job_candidate\(uuid\) from public, anon, authenticated/i, "Public RPC must be inaccessible to public roles");
  includes(migration, /grant execute on function public\.tc_publish_verified_external_job_candidate\(uuid\) to service_role/i, "Public RPC must be service-role only");
  includes(config, /\[functions\.publish-verified-external-job-candidates\][\s\S]*?verify_jwt = false/, "Signed scheduler endpoint config missing");
  assert.doesNotMatch(publisher, /SUPABASE_SERVICE_ROLE_KEY.{0,200}return reply|console\.log\([^)]*serviceKey/i, "Service key must never be returned or logged");
});

test("static local links in core workflows resolve to repository files", () => {
  const pages = [
    "index.html", "job-seeker-auth.html", "employer-auth.html",
    "private-jobs.html", "international-jobs.html",
    "apply-private-job.html", "apply-international-job.html",
    "company-job-portal.html", "mangai-control-center.html",
  ];
  const missing = [];
  for (const page of pages) {
    const html = read(page);
    const attrs = /\b(?:href|src)=["']([^"']+)["']/gi;
    for (const match of html.matchAll(attrs)) {
      const value = match[1].trim();
      if (!value || value.startsWith("#") || value.startsWith("?") ||
          /^(?:https?:|mailto:|tel:|javascript:|data:|\/\/)/i.test(value)) continue;
      const target = value.split(/[?#]/, 1)[0];
      if (!target) continue;
      const siteTarget = target === "/" ? "index.html" : target;
      // A leading slash is site-root-relative, not an external URL.
      const localTarget = target.startsWith("/")
        ? target.slice(1)
        : (page.includes("/") ? page.slice(0, page.lastIndexOf("/") + 1) + target : target);
      const resolved = resolve(root, localTarget);
      if (!existsSync(resolved)) missing.push(`${page} -> ${value}`);
    }
  }
  assert.deepEqual(missing, [], `Broken local links: ${missing.join("; ")}`);
});

test("Super Admin documents declare English and the shared language helper defaults to English", () => {
  const language = read("admin-language.js");
  includes(language, /let\s+language\s*=\s*['"]en['"]/, "Super Admin language helper must default to English");
  includes(language, /let\s+preferred\s*=\s*['"]en['"]/, "New Super Admin language preference must default to English");
  includes(language, /tc_admin_language_v2/, "Legacy Tamil preference must not override the new English default");
  for (const file of ["super-admin-control-center.html", "super-admin-notifications.html", "super-admin-review-center.html"]) {
    includes(read(file), /<html[^>]*lang=["']en["']/i, file + " must declare English as its document language");
  }
});


test("private and international Apply actions lead only to employer application destinations", () => {
  for (const [file, internalRoute] of [
    ["private-job-details.html", /apply-private-job\\.html\\?id=/i],
    ["international-job-details.html", /apply-international-job\\.html\\?id=/i]
  ]) {
    const html = read(file);
    assert.doesNotMatch(html, internalRoute, file + " must not offer an unapproved TAMILAN CAREERS application form");
    includes(html, /const apply\\s*=\\s*url\\(j\\.application_url\\)/, file + " must use the employer application URL from the job record");
    includes(html, /Continue to the employer application page/, file + " must identify the employer application destination");
    includes(html, /target="_blank" rel="noopener noreferrer"/, file + " must open the employer destination safely");
  }
});

test("all HTML pages have resolvable local href and src targets", () => {
  const htmlFiles = readdirSync(root, { recursive: true })
    .filter((file) => typeof file === "string" && file.endsWith(".html"));
  const available = new Set(readdirSync(root, { recursive: true }).map(String).map((file) => file.replaceAll("\\", "/")));
  const missing = [];
  for (const page of htmlFiles) {
    const html = read(page);
    const attrs = /\b(?:href|src)=["']([^"']+)["']/gi;
    for (const match of html.matchAll(attrs)) {
      const value = match[1].trim();
      if (!value || value.startsWith("#") || value.startsWith("?") ||
          /^(?:https?:|mailto:|tel:|javascript:|data:|\/\/)/i.test(value)) continue;
      const target = value.split(/[?#]/, 1)[0];
      if (!target) continue;
      const siteTarget = target === "/" ? "index.html" : target;
      const pageDirectory = page.includes("/") ? page.slice(0, page.lastIndexOf("/")) : ".";
      const absoluteTarget = target.startsWith("/")
        ? resolve(root, siteTarget.replace(/^\/+/, ""))
        : resolve(root, pageDirectory, siteTarget);
      const clean = relative(root, absoluteTarget).replaceAll("\\", "/");
      if (!available.has(clean)) missing.push(page + " -> " + value);
    }
  }
  assert.deepEqual(missing, [], "Broken local targets across " + htmlFiles.length + " HTML pages: " + missing.join("; "));
});
