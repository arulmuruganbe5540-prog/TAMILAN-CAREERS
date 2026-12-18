import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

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
    "private-job-search-guide.html",
    "international-job-safety-guide.html",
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
    "private-job-search-guide.html", "international-job-safety-guide.html",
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


test("homepage state selector binds one change handler without accumulating listeners", () => {
  const home = read("index.html");
  includes(home, /select\.onchange\s*=\s*\(\)\s*=>/, "State selector should use a single replaceable change handler");
  assert.doesNotMatch(home, /homeStateSelect[^\n]*addEventListener\(['"]change['"]/, "Homepage must not attach a second selector listener");
  assert.doesNotMatch(home, /select\.addEventListener\(['"]change['"]/, "Refresh must not accumulate state selector listeners");
});


test("private and international job guidance pages are indexable, linked and included in both sitemaps", () => {
  const privateGuide = read("private-job-search-guide.html");
  const internationalGuide = read("international-job-safety-guide.html");
  const privateListing = read("private-jobs.html");
  const internationalListing = read("international-jobs.html");
  const sitemap = read("sitemap-static.xml");
  const sitemapWorkflow = read(".github/workflows/refresh-job-sitemaps.yml");
  for (const [name, html] of [["private", privateGuide], ["international", internationalGuide]]) {
    includes(html, /<html[^>]*lang=["']en["']/i, name + " guide must use English");
    includes(html, /<meta[^>]*name=["']description["']/i, name + " guide description missing");
    includes(html, /<link[^>]*rel=["']canonical["']/i, name + " guide canonical missing");
    includes(html, /<meta[^>]*name=["']robots["'][^>]*index,follow/i, name + " guide must be indexable");
    includes(html, /<main[\s>]/i, name + " guide main content missing");
    includes(html, /<footer[\s>]/i, name + " guide footer navigation missing");
    assert.ok((html.match(/<h2\b/gi) || []).length >= 5, name + " guide should contain substantive sections");
  }
  includes(privateListing, /private-job-search-guide\.html/, "Private listing must link to its guide");
  includes(internationalListing, /international-job-safety-guide\.html/, "International listing must link to its guide");
  includes(internationalGuide, /https:\/\/www\.mea\.gov\.in\/issues-of-intending-emigrants\.htm/, "International guide must link to MEA guidance");
  includes(internationalGuide, /https:\/\/emigrate\.gov\.in\//, "International guide must link to eMigrate");
  includes(sitemap, /https:\/\/tamilancareers\.in\/private-job-search-guide\.html/, "Private guide missing from static sitemap");
  includes(sitemap, /https:\/\/tamilancareers\.in\/international-job-safety-guide\.html/, "International guide missing from static sitemap");
  includes(sitemapWorkflow, /private-job-search-guide\.html/, "Scheduled sitemap must retain private guide");
  includes(sitemapWorkflow, /international-job-safety-guide\.html/, "Scheduled sitemap must retain international guide");
});


test("private and international Apply actions use employer-provided destinations only", () => {
  for (const [file, internalRoute] of [
    ["private-job-details.html", /apply-private-job\.html\?id=/i],
    ["international-job-details.html", /apply-international-job\.html\?id=/i]
  ]) {
    const html = read(file);
    assert.doesNotMatch(html, internalRoute, file + " must not offer an internal application form");
    assert.match(html, /const apply\s*=\s*url\(j\.application_url\)/, file + " must use the employer application URL");
    assert.match(html, /Continue to the employer application page/, file + " must label the employer destination");
  }
});

test("Super Admin language defaults to English while Tamil remains selectable", () => {
  const language = read("admin-language.js");
  assert.match(language, /let language='en'/);
  assert.match(language, /let preferred='en'/);
  assert.match(language, /tc_admin_language_v2/);
  for (const file of ["super-admin-control-center.html", "super-admin-notifications.html", "super-admin-review-center.html"]) {
    assert.match(read(file), /<html lang="en">/i, file + " should declare English");
  }
});


test("AdSense readiness guidance pages are original, indexable, linked and included in sitemap", () => {
  const privateGuide = read("private-job-search-guide.html");
  const internationalGuide = read("international-job-safety-guide.html");
  const privateListing = read("private-jobs.html");
  const internationalListing = read("international-jobs.html");
  const sitemap = read("sitemap-static.xml");
  const sitemapWorkflow = read(".github/workflows/refresh-job-sitemaps.yml");
  for (const [name, html] of [["private", privateGuide], ["international", internationalGuide]]) {
    includes(html, /<html[^>]*lang=["']en["']/i, name + " guide must use English");
    includes(html, /<meta[^>]*name=["']description["']/i, name + " guide description missing");
    includes(html, /<link[^>]*rel=["']canonical["']/i, name + " guide canonical missing");
    includes(html, /<meta[^>]*name=["']robots["'][^>]*index,follow/i, name + " guide must be indexable");
    includes(html, /<main[\s>]/i, name + " guide main content missing");
    includes(html, /<footer[\s>]/i, name + " guide footer navigation missing");
    assert.ok((html.match(/<h2\b/gi) || []).length >= 5, name + " guide should contain substantive section headings");
  }
  includes(privateListing, /private-job-search-guide\.html/, "Private listing must link to its job search guide");
  includes(internationalListing, /international-job-safety-guide\.html/, "International listing must link to its safety guide");
  includes(internationalGuide, /https:\/\/www\.mea\.gov\.in\/issues-of-intending-emigrants\.htm/, "International guide must link to MEA emigrant guidance");
  includes(internationalGuide, /https:\/\/emigrate\.gov\.in\//, "International guide must link to the official eMigrate portal");
  includes(sitemap, /https:\/\/tamilancareers\.in\/private-job-search-guide\.html/, "Private guide must be in static sitemap");
  includes(sitemap, /https:\/\/tamilancareers\.in\/international-job-safety-guide\.html/, "International guide must be in static sitemap");
  includes(sitemapWorkflow, /private-job-search-guide\.html/, "Scheduled sitemap refresh must preserve the private guide");
  includes(sitemapWorkflow, /international-job-safety-guide\.html/, "Scheduled sitemap refresh must preserve the international guide");
});


test("Job listing pages distinguish empty results from data-service failures and bound loading time", () => {
  const home = read("index.html");
  const government = read("government-jobs.html");
  const privateJobs = read("private-jobs.html");
  const internationalJobs = read("international-jobs.html");
  for (const [name, html] of [["home", home], ["government", government], ["private", privateJobs], ["international", internationalJobs]]) {
    includes(html, /Request timed out/, name + " query must have a bounded wait");
    includes(html, /location\.reload\(\)/, name + " error state must offer a retry");
  }
  includes(home, /window\.supabase&&window\.supabase\.createClient/, "Homepage must handle an unavailable Supabase client");
  includes(home, /jobsLoadError/, "Homepage must distinguish government-job load failure from an empty published list");
  includes(home, /resourcesLoadError/, "Homepage must distinguish exam-resource load failure from an empty list");
  includes(privateJobs, /This is a data-loading issue, not an empty job list/, "Private page must explain data failures separately");
  includes(internationalJobs, /This is a data-loading issue, not an empty job list/, "International page must explain data failures separately");
  includes(government, /Published government job information is temporarily unavailable/, "Government listing must show a clear unavailable state");
});


test("AdSense loader stays disabled across all public top-level pages until approval", () => {
  const publicPages = readdirSync(root).filter((file) => file.endsWith(".html"));
  assert.ok(publicPages.length >= 40, "Public page inventory should be scanned");
  const loaderUrls = ["pagead2.googlesyndication.com/pagead/js/adsbygoogle.js", "www.googletagservices.com/pagead/js/adsbygoogle.js"];
  const activeAds = [];
  for (const file of publicPages) {
    const html = read(file);
    if (loaderUrls.some((url) => html.includes(url))) activeAds.push(file);
  }
  assert.deepEqual(activeAds, [], `AdSense loader must remain absent until approval: ${activeAds.join(", ")}`);
});


test("homepage central and state sections classify jobs by normalized scope and category", () => {
  const home = read("index.html");
  includes(home, /function governmentType\(j\)/, "Homepage must normalize government scope and category before section filtering");
  includes(home, /scope==='central'\|\|scope==='central government'/, "Central scope values must be recognized");
  includes(home, /scope==='state'\|\|scope==='state government'/, "State scope values must be recognized");
  includes(home, /category\.includes\('central'\)/, "Central category variants must be recognized");
  includes(home, /category\.includes\('state'\)\|\|category\.includes\('tamil nadu'\)/, "State and Tamil Nadu category variants must be recognized");
  includes(home, /jobRows\('central',jobs\.filter\(j=>governmentType\(j\)==='central'\)\)/, "Central homepage section must use normalized classification");
  includes(home, /jobRows\('tn',jobs\.filter\(j=>governmentType\(j\)==='state'\)\)/, "All-State homepage section must use normalized classification");
});


test("government job publishing requires qualification and an official source while drafts remain allowed", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /status==='published'&&!\(education\|\|qualification\)/, "Published government jobs must include education level or subject qualification");
  includes(admin, /status==='published'&&!\(application\|\|website\|\|notice\)/, "Published government jobs must include at least one official source URL");
  includes(admin, /Drafts can still be saved without this information/, "Drafts must remain saveable when qualification or source details are incomplete");
  includes(admin, /Only valid HTTP or HTTPS links are accepted/, "Government job URLs must remain restricted to HTTP or HTTPS");
});

test("government publishing form explains conditional requirements accessibly and focuses missing fields", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /id="publishGuidance"[^>]*role="note"/, "Publishing requirements must be explained in an accessible guidance note");
  assert.ok((admin.match(/aria-describedby="publishGuidance"/g) || []).length >= 5, "Qualification and official source fields must reference the publishing guidance");
  includes(admin, /id="postResult"[^>]*aria-live="polite"/, "Validation feedback must be announced to assistive technology");
  includes(admin, /const announceValidation=\(message,field\)=>\{result\.textContent=message;if\(field\)form\.elements\.namedItem\(field\)\?\.focus\(\);\}/, "Conditional validation must focus the field needing attention");
});

test("invalid government recruitment URLs focus the exact field that needs correction", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /\[\[application,'application_url'\],\[website,'official_website_url'\],\[notice,'official_notification_url'\]\]/, "Each official URL must be validated with its own field name");
  includes(admin, /if\(u&&!urlOk\(u\)\)\{announceValidation\('Only valid HTTP or HTTPS links are accepted\.',field\);return\}/, "Invalid URLs must announce the error and focus the invalid field");
});

test("government job form rejects inconsistent application dates, salary and experience ranges", () => {
  const admin = read("super-admin-government-jobs.html");
  assert.ok(admin.includes("if(startDate&&deadline&&startDate>deadline){announceValidation('Application start date must be on or before the application deadline.','application_deadline');return}"), "Application start date must not be after its deadline");
  assert.ok(admin.includes("if(salaryMin!==null&&salaryMax!==null&&salaryMin>salaryMax){announceValidation('Minimum salary cannot be greater than maximum salary.','salary_max');return}"), "Minimum salary must not exceed maximum salary");
  assert.ok(admin.includes("if(experienceMin!==null&&experienceMax!==null&&experienceMin>experienceMax){announceValidation('Minimum experience cannot be greater than maximum experience.','experience_max');return}"), "Minimum experience must not exceed maximum experience");
});

test("government job form announces and focuses missing required title or description", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /if\(!title\)\{announceValidation\('Job title is required\.',\s*'job_title'\);return\}/, "Missing job title must announce the error and focus its field");
  includes(admin, /if\(!description\)\{announceValidation\('Job description is required\.',\s*'description'\);return\}/, "Missing description must announce the error and focus its field");
  assert.ok(admin.indexOf("const announceValidation=") < admin.indexOf("if(!title)"), "Accessible validation helper must be defined before required-field checks");
});

test("government job publishing rejects expired deadlines, invalid vacancy counts and malformed contact email", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /status==='published'&&deadline\)\{const now=new Date\(\),todayLocal=/, "Published jobs must compare the application deadline with the current local date");
  includes(admin, /if\(deadline<todayLocal\)\{announceValidation\('Application deadline has already passed\./, "Expired application deadlines must be rejected for publishing");
  includes(admin, /if\(vacancies!==null&&\(!Number\.isInteger\(vacancies\)\|\|vacancies<=0\)\)/, "Vacancies, when supplied, must be a positive whole number");
  assert.ok(admin.includes("if(contactEmail&&!/"), "A supplied contact email must be validated");
  assert.ok(admin.includes(".test(contactEmail))"), "Contact email validation must complete before saving");
  includes(admin, /vacancies:vacancies,/, "The validated vacancy count must be the value saved");
});

test("government job form prevents concurrent submissions and always unlocks the submit button", () => {
  const admin = read("super-admin-government-jobs.html");
  const guard = admin.indexOf("let submissionInProgress=false;form.addEventListener('submit'");
  const submit = admin.indexOf("form.addEventListener('submit',async e=>", guard);
  const auth = admin.indexOf("await db.auth.getUser()", submit);
  const duplicate = admin.indexOf("await findExistingJobs(row)", submit);
  const unlock = admin.indexOf("finally{submissionInProgress=false;if(submitButton)submitButton.disabled=false;}", submit);
  assert.ok(guard >= 0 && submit > guard, "Submission lock must be initialized immediately before the form handler");
  assert.ok(submit < auth && auth < duplicate, "Submission lock must be active before asynchronous authentication and duplicate checks");
  assert.ok(admin.indexOf("if(submissionInProgress)return;", submit) < auth, "Concurrent submissions must return before starting another request");
  assert.ok(admin.indexOf("if(submitButton)submitButton.disabled=true;", submit) < auth, "Submit button must disable before asynchronous work begins");
  assert.ok(unlock > duplicate, "Submission lock and button must be restored in finally after all early returns");
});

test("successful government job save resets filters and opens the refreshed directory", () => {
  const admin = read("super-admin-government-jobs.html");
  const save = admin.indexOf("result.textContent='Job post saved successfully in government_jobs.");
  const reset = admin.indexOf("page=0;searchTerm='';statusFilter='';", save);
  const refresh = admin.indexOf("if(typeof window.refreshGovernmentJobDirectory==='function')await window.refreshGovernmentJobDirectory();", save);
  const directory = admin.indexOf("document.querySelector('[data-om-view=\"records\"]')?.click();", save);
  const notice = admin.indexOf("note('Job post saved successfully. Job Directory refreshed and filters cleared.');", save);
  assert.ok(save >= 0 && reset > save && refresh > reset && directory > refresh && notice > directory, "After a successful save, reset filters/page, refresh records, open the directory and announce success");
  includes(admin, /document\.getElementById\('search'\)\.value='';document\.getElementById\('statusFilter'\)\.value='';/, "Directory search and status controls must be cleared after a successful save");
});

test("government job submission reports unexpected async failures and always releases its lock", () => {
  const admin = read("super-admin-government-jobs.html");
  const submit = admin.indexOf("form.addEventListener('submit',async e=>");
  const catchAt = admin.indexOf("}catch(err){result.textContent='Unable to complete job post: '", submit);
  const unlock = admin.indexOf("finally{submissionInProgress=false;if(submitButton)submitButton.disabled=false;}", submit);
  assert.ok(submit >= 0 && catchAt > submit && unlock > catchAt, "Unexpected async failures must be announced before the submission lock is released");
  includes(admin, /catch\(err\)\{result\.textContent='Unable to complete job post: '\+String\(err\?\.message\|\|err\|\|'Unexpected error\. Please try again\.'\)/, "Unexpected authentication, duplicate-check or save exceptions must produce visible feedback");
});

test("native required-field and input validation is announced before form submission", () => {
  const admin = read("super-admin-government-jobs.html");
  const listener = admin.indexOf("form.addEventListener('invalid',e=>");
  const submit = admin.indexOf("form.addEventListener('submit',async e=>");
  assert.ok(listener >= 0 && submit > listener, "Native invalid listener must be registered before the submit handler");
  assert.ok(listener < admin.indexOf("const esc=s=>String(s||'')"), "Native invalid listener must be registered during form initialization, not inside submission");
  includes(admin, /id="postResult"[^>]*aria-live="polite"/, "Native validation announcements must use the accessible live region");
});


test("government Job Directory distinguishes empty results from load failures and keeps status controls recoverable", () => {
  const admin = read("super-admin-government-jobs.html");
  const statusStart = admin.indexOf("async function saveநிலை(id,button){");
  const statusEnd = admin.indexOf("async function loadRows(){", statusStart);
  const status = admin.slice(statusStart, statusEnd);
  includes(status, /try\{[\s\S]*?await loadStats\(\);await loadRows\(\);[\s\S]*?catch\(err\)\{[\s\S]*?note\('Unable to update status:/, "Status update exceptions must be shown to the admin");
  includes(status, /button\.disabled=false;/, "Save button must always be re-enabled after success or failure");

  const loadStart = statusEnd;
  const loadEnd = admin.indexOf("$('searchBtn').addEventListener", loadStart);
  const loader = admin.slice(loadStart, loadEnd);
  includes(loader, /Unable to load Job Directory records\. Please try again\./, "Database failures must not be rendered as an empty result set");
  includes(loader, /if\(error\)throw new Error\(error\.message\)/, "Primary Job Directory query errors must enter the error state");
  includes(loader, /if\(totalResult\.error\)throw new Error\(totalResult\.error\.message\)/, "Count query errors must not silently report zero records");
  includes(loader, /\$\('prev'\)\.disabled=true;\$\('next'\)\.disabled=true;/, "Pagination must be disabled while the directory is unavailable");
  includes(admin, /No பதிவுகள் match this search\./, "A successful empty query must retain the genuine no-results message in render()");
});


test("government Job Directory ignores stale search responses and locks pagination while loading", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /directoryRequest=0/, "Directory requests must have a monotonic request identity");
  const start = admin.indexOf("async function loadRows(){");
  const end = admin.indexOf("$('searchBtn').addEventListener", start);
  const loader = admin.slice(start, end);
  includes(loader, /const requestId=\+\+directoryRequest;/, "Each directory load must get a new request identity");
  assert.ok((loader.match(/if\(requestId!==directoryRequest\)return;/g)||[]).length >= 2, "Stale data and count responses must be ignored");
  includes(loader, /\$\('prev'\)\.disabled=true;\$\('next'\)\.disabled=true;/, "Pagination must be locked while loading");
  includes(admin, /if\(!\$\('next'\)\.disabled\)\{page\+\+;loadRows\(\);\}/, "Next handler must reject clicks while disabled");
  includes(admin, /if\(!\$\('prev'\)\.disabled&&page>0\)\{page--;loadRows\(\);\}/, "Previous handler must reject clicks while disabled");
});


test("government Job Directory statistics load independently, preserve errors and ignore stale responses", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /directoryRequest=0,statsRequest=0/, "Statistics requests must have their own sequence token");
  const start = admin.indexOf("async function loadStats(){");
  const end = admin.indexOf("function render(rows){", start);
  const loader = admin.slice(start, end);
  includes(loader, /const requestId=\+\+statsRequest;/, "Each statistics refresh must get a new request identity");
  includes(loader, /Promise\.all\(specs\.map\(async\(\[id,status\]\)=>\{/, "Independent counts must load concurrently");
  includes(loader, /catch\(err\)\{return \{id,value:'—',error:/, "Thrown query failures must be converted into unavailable counts");
  includes(loader, /if\(requestId!==statsRequest\)return;/, "Stale statistics responses must not overwrite newer counts");
  includes(loader, /el\.textContent=item\.value;if\(item\.error\)\{el\.title='Count unavailable: '\+item\.error;/, "Failed counts must display unavailable rather than a misleading zero");
  includes(loader, /el\.removeAttribute\('title'\);el\.removeAttribute\('aria-label'\);/, "Successful later refreshes must clear stale error accessibility metadata");
});


test("successful government job save refreshes the directory through an explicit cross-script bridge", () => {
  const admin = read("super-admin-government-jobs.html");
  const bridge = admin.indexOf("window.refreshGovernmentJobDirectory=async()=>{await loadStats();await loadRows();};");
  const save = admin.indexOf("if(typeof window.refreshGovernmentJobDirectory==='function')await window.refreshGovernmentJobDirectory();");
  const iifeEnd = admin.indexOf("})();", admin.indexOf("const PAGE_SIZE=10;"));
  assert.ok(bridge >= 0 && iifeEnd > bridge, "The directory IIFE must expose a refresh function before it closes");
  assert.ok(save > iifeEnd, "The separate posting-form script must invoke the exposed refresh bridge");
  assert.ok(!admin.includes("if(typeof loadStats==='function')await loadStats();if(typeof loadRows==='function')await loadRows();"), "The posting form must not rely on inaccessible IIFE-local functions");
  const saveSuccess = admin.indexOf("Job post saved successfully in government_jobs.");
  assert.ok(saveSuccess >= 0 && save > saveSuccess, "The shared refresh bridge must run after a successful insert");
});


test("government status updates require database confirmation and restore controls on failure", () => {
  const admin = read("super-admin-government-jobs.html");
  const start = admin.indexOf("async function saveநிலை(id,button){");
  const end = admin.indexOf("async function loadRows(){", start);
  const status = admin.slice(start, end);
  assert.ok(status.includes("select.disabled=true;"), "The status selector must be locked while an update is pending");
  assert.ok(status.includes(".select('id,status').maybeSingle()"), "The update must request confirmation of the changed row");
  assert.ok(status.includes("if(!data||data.status!==next)throw new Error"), "A missing or mismatched database result must not be reported as success");
  assert.ok(status.includes("if(select.isConnected)select.value=old;"), "A failed update must restore the persisted status selection");
  assert.ok(status.includes("if(select.isConnected)select.disabled=false;"), "The selector must be unlocked after completion");
  assert.ok(status.includes("if(!statuses.some(([value])=>value===next))"), "Only configured status options may be submitted");
});


test("Plan 6 Tamil Nadu content stays separate, Super Admin gated, and approved-only in public pages", () => {
  const helper = read("tamil-regional-content.js");
  assert.match(helper, /translation_status/);
  assert.match(helper, /isTamilNaduGovernment/);
  assert.match(helper, /isTamilNaduPrivate/);
  assert.match(helper, /async function loadApprovedTranslations/);
  assert.match(helper, /eq\('translation_status','approved'\)/);

  const admin = read("super-admin-tamil-translations.html");
  assert.match(admin, /user_roles/);
  assert.match(admin, /super_admin/);
  assert.match(admin, /PLAN6_QUEUE_START/);
  assert.match(admin, /official_source_check/);
  assert.match(admin, /tc_admin_list_translation_audit/);

  for (const file of [
    "government-jobs.html",
    "state-jobs.html",
    "government-job-details.html",
    "private-jobs.html",
    "private-job-details.html",
    "apply-private-job.html",
    "8th-pass-government-jobs.html",
    "10th-pass-government-jobs.html",
    "12th-pass-government-jobs.html",
    "iti-government-jobs.html",
    "diploma-government-jobs.html",
    "degree-government-jobs.html",
    "state-department.html",
    "state-category-jobs.html"
  ]) {
    const html = read(file);
    assert.match(html, /tamil-regional-content\.js/, file + " must load the regional translation helper");
  }

  const reviewMigration = read("supabase/migrations/20261205091816_plan6_translation_review_guards.sql");
  const queueMigration = read("supabase/migrations/20261205091820_plan6_auto_queue_new_tamil_jobs.sql");
  assert.match(reviewMigration, /government_translation_review_guard/);
  assert.match(reviewMigration, /private_translation_review_guard/);
  assert.match(reviewMigration, /translation_review_audit/);
  assert.match(queueMigration, /government_jobs_enqueue_tamil_translation/);
  assert.match(queueMigration, /private_jobs_enqueue_tamil_translation/);
});


test("Blogger-style Super Admin Layout and Reading List are connected to secured persistent settings", () => {
  const admin = read("super-admin-mangai.html");
  for (const label of ["New Post","Posts","Stats","Comments","Earnings","Pages","Layout","Theme","Settings","Reading List","Help &amp; Feedback","View Blog"]) {
    assert.ok(admin.includes(label), "Blogger dashboard menu should retain " + label);
  }
  assert.match(admin, /data-view="layout"/);
  assert.match(admin, /id="view-layout"/);
  assert.match(admin, /async function loadLayout\(\)/);
  assert.match(admin, /layoutConfig=\{hidden_sections:\[\],gadgets:\[\],gadget_columns:2,gadget_width:50/);
  assert.match(admin, /layout_config:layoutConfig/);
  assert.match(admin, /draggable="true"/);
  assert.match(admin, /function openGadgetEditor/);
  assert.match(admin, /function deleteGadget/);
  assert.match(admin, /saveFullLayout/);
  assert.match(admin, /data-view="reading-list"/);
  assert.match(admin, /id="view-reading-list"/);
  assert.match(admin, /blogger_reading_list_sources/);
  assert.match(admin, /async function loadReadingList\(\)/);
  assert.match(admin, /async function removeReadingSource\(id\)/);
  assert.match(admin, /activeView==='reading-list'\)await loadReadingList\(\)/);

  const homepage = read("index.html");
  assert.match(homepage, /select\('site_name,headline,subtitle,primary_color,layout_config'\)/);
  for (const id of ["latest-jobs","central-jobs","tn-jobs","qualification-jobs","answer-keys","results","exam-dates","admit-cards","government-directory"]) {
    assert.ok(homepage.includes("'" + id + "'"), "Public homepage should allow Layout settings for " + id);
  }

  const layoutMigration = read("supabase/migrations/20261205131500_add_blogger_homepage_layout_config.sql");
  assert.match(layoutMigration, /add column if not exists layout_config jsonb/i);
  const readingMigration = read("supabase/migrations/20261205132000_create_blogger_reading_list_sources.sql");
  assert.match(readingMigration, /enable row level security/i);
  assert.match(readingMigration, /private\.is_super_admin\(\)/);
  assert.match(readingMigration, /grant select, insert, update, delete.*authenticated/i);
});

test("Blogger-style Settings console covers the settings groups and uses Super Admin-only storage", () => {
  const settings = read("super-admin-site-settings.html");
  for (const section of ["Basic","Privacy","Publishing","Permissions","Posts","Comments","Email","Formatting","Meta tags","Errors and redirects","Crawlers and indexing","Monetization","Manage Blog","Site feed","General"]) {
    assert.ok(settings.includes("<h2>" + section + "</h2>"), "Settings page should include " + section);
  }
  assert.match(settings, /tcRequireAdminMfa/);
  assert.match(settings, /from\('blogger_site_settings'\)/);
  assert.match(settings, /upsert\(\{singleton:true,settings:cfg/);
  assert.match(settings, /Remove your blog/);
  assert.match(settings, /Disabled\. This page cannot delete/i);
  assert.match(settings, /Google Search Console/);
  assert.match(settings, /Manage AdSense/);

  const migration = read("supabase/migrations/20261205143000_blogger_style_settings_console.sql");
  assert.match(migration, /create table if not exists public\.blogger_site_settings/i);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /private\.is_super_admin\(\)/);
  assert.match(migration, /grant select, insert, update, delete on public\.blogger_site_settings to authenticated/i);
  const publicSettingsMigration = read("supabase/migrations/20261205150000_connect_public_blogger_settings_runtime.sql");
  assert.match(publicSettingsMigration, /create or replace function public\.get_public_blogger_settings/i);
  assert.match(publicSettingsMigration, /grant execute on function public\.get_public_blogger_settings\(\) to anon, authenticated/i);
  const extendedSettingsMigration = read("supabase/migrations/20261205153000_extend_public_settings_404_redirects.sql");
  assert.match(extendedSettingsMigration, /custom_404/);
  assert.match(extendedSettingsMigration, /custom_redirects/);
  const homepage = read("index.html");
  assert.match(homepage, /rpc\('get_public_blogger_settings'\)/);
  assert.match(homepage, /LATEST_PAGE_SIZE/);
  const notFound = read("404.html");
  assert.match(notFound, /rpc\('get_public_blogger_settings'\)/);
  assert.match(notFound, /location\.replace/);
});

test("Blogger-style crawler, ads and RSS settings have a scheduled live synchronizer", () => {
  const workflow = read(".github/workflows/sync-blogger-live-settings.yml");
  const settings = read("super-admin-site-settings.html");
  const home = read("index.html");
  const feedFile = read("feed.xml");
  includes(feedFile, /<rss version="2\.0"/, "RSS endpoint must contain a valid RSS 2.0 document");
  includes(workflow, /get_public_blogger_settings/, "Settings RPC must be used by the sync workflow");
  includes(workflow, /custom_robots_txt_enabled/, "Custom robots.txt must be synchronized");
  includes(workflow, /custom_ads_txt_enabled/, "Custom ads.txt must be synchronized");
  includes(workflow, /feed\.xml/, "Public RSS feed must be generated");
  includes(workflow, /government_jobs/, "Government jobs must be included in the RSS feed");
  includes(workflow, /private_jobs/, "Private jobs must be included in the RSS feed");
  includes(workflow, /international_jobs/, "International jobs must be included in the RSS feed");
  includes(settings, /\/feed\.xml/, "Settings must disclose the live RSS feed endpoint");
  includes(home, /href=["\x27]feed\.xml["\x27]/, "Public homepage must link to the RSS feed");
});

test("Blogger comment location setting controls existing community comment availability", () => {
  const settings = read("super-admin-site-settings.html");
  includes(settings, /comments_enabled:enabled/, "Saving comment location must update the existing community comments switch");
  includes(settings, /cfg\.comments\.location!=='hide'/, "Hide comment location must disable community comments");
  includes(settings, /community_settings/, "Settings must use the existing community settings table");
  includes(settings, /tcRequireAdminMfa/, "Comment settings remain MFA protected");
});

test("Blogger email and permissions sections show protected live summaries", () => {
  const settings = read("super-admin-site-settings.html");
  const migration = read("supabase/migrations/20261205160000_blogger_email_permissions_admin_summary.sql");
  includes(settings, /rpc\('get_blogger_admin_summary'\)/, "Admin summary must be loaded through the protected RPC");
  includes(settings, /emailOptInCount/, "Email opt-in total must be displayed");
  includes(settings, /emailSentCount/, "Sent email delivery total must be displayed");
  includes(settings, /emailFailedCount/, "Failed email delivery total must be displayed");
  includes(settings, /roleSuperAdmin/, "Super Admin role total must be displayed");
  includes(settings, /roleModerator/, "Moderator role total must be displayed");
  includes(settings, /RESEND_API_KEY/, "The page must explain that email provider secrets remain server-side");
  includes(migration, /security definer/i, "Summary RPC must run with protected server privileges");
  includes(migration, /private\.is_super_admin\(\)/, "Only Super Admin may read aggregate admin metrics");
  includes(migration, /revoke all on function public\.get_blogger_admin_summary\(\) from public, anon/i, "Anonymous users must not execute the admin summary RPC");
  includes(migration, /grant execute on function public\.get_blogger_admin_summary\(\) to authenticated/i, "Authenticated role may call the RPC subject to its Super Admin guard");
});

test("Blogger admin invitations are Super Admin MFA protected and cannot grant Super Admin", () => {
  const settings = read("super-admin-site-settings.html");
  const edge = read("supabase/functions/manage-blogger-admin-invitations/index.ts");
  const migration = read("supabase/migrations/20261205161000_blogger_admin_invitation_management.sql");
  includes(settings, /manage-blogger-admin-invitations/, "Permissions UI must call the live invitation Edge Function");
  includes(settings, /adminInviteEmail/, "Permissions UI must collect an invitee email");
  includes(settings, /adminInviteRole/, "Permissions UI must select an existing assignable role");
  includes(settings, /Revoke/, "Permissions UI must provide role revocation");
  includes(edge, /currentLevel!=="aal2"/, "Invitation service must require verified MFA assurance level 2");
  includes(edge, /role==="admin"\|\|role==="moderator"/, "Only Admin and Moderator roles can be assigned");
  includes(edge, /inviteUserByEmail/, "New account invitations must use Supabase Auth email invitations");
  includes(edge, /user_roles/, "Role grants must use the existing user_roles table");
  includes(edge, /consume_edge_function_rate_limit/, "Invitation service must enforce request rate limits");
  includes(edge, /The user account itself was not deleted/, "Revoking access must not delete the account");
  includes(migration, /enable row level security/i, "Invitation records must have RLS enabled");
  includes(migration, /revoke all on table public\.blogger_admin_invitations from public,anon,authenticated/i, "Invitation records must not be directly exposed to browser roles");
  includes(migration, /grant all on table public\.blogger_admin_invitations to service_role/i, "Only the server-side service role may manage invitation records");
});

test("Blogger Email settings display live dispatcher and provider readiness without exposing secrets", () => {
  const settings = read("super-admin-site-settings.html");
  const migration = read("supabase/migrations/20261205170000_blogger_email_delivery_health_status.sql");
  includes(settings, /rpc\('get_blogger_email_delivery_status'\)/, "Email settings must read live delivery health");
  includes(settings, /emailWorkerStatus/, "Email settings must show scheduled worker status");
  includes(settings, /emailProviderStatus/, "Email settings must show provider readiness");
  includes(settings, /emailDispatchSchedule/, "Email settings must show dispatch cadence");
  includes(settings, /emailLastCheck/, "Email settings must show the latest check time");
  includes(migration, /tc-notification-email-dispatch/, "Health RPC must inspect the existing email dispatch job");
  includes(migration, /provider_not_configured/, "Health RPC must distinguish a missing provider configuration");
  includes(migration, /private\.is_super_admin\(\)/, "Health RPC must require Super Admin access");
  includes(migration, /revoke all on function public\.get_blogger_email_delivery_status\(\) from public, anon/i, "Anonymous users must not execute the health RPC");
});


test("Government non-job notices use a dedicated public detail layout and never emit JobPosting schema", () => {
  const details = read("government-job-details.html");
  includes(details, /function renderGovernmentUpdate\(/, "Government update types must have their own public renderer");
  includes(details, /governmentPostType!=='Government Job'/, "Non-job notices must branch away from the job detail layout");
  includes(details, /TAMILAN_CAREERS_POST_FIELDS/, "Public details must read the persisted type-specific fields");
  includes(details, /Hall Ticket Download/, "Admit card download links must have a readable public label");
  includes(details, /Result \/ Rank List/, "Result links must have a readable public label");
  includes(details, /Answer Key PDF/, "Answer key links must have a readable public label");
  includes(details, /Syllabus PDF/, "Syllabus links must have a readable public label");
  includes(details, /Timetable PDF/, "Timetable links must have a readable public label");
  includes(details, /Non-job government updates must never emit JobPosting structured data/, "Non-job notices must not be marked as JobPosting");
  const renderer = details.slice(details.indexOf("function renderGovernmentUpdate("), details.indexOf("if(governmentPostType!=='Government Job')"));
  assert.ok(!renderer.includes("<table"), "Non-job public detail renderer must not use tables");
});

test("Government post type selector shows type-specific fields and prevents non-job JobPosting publication", () => {
  const admin = read("super-admin-government-jobs.html");
  for (const type of ["Government Job", "Exam Notification", "Admit Card/Hall Ticket", "Result", "Answer Key", "Syllabus", "Exam Timetable", "Counselling/Certificate Verification", "Other Government Update"]) {
    assert.ok(admin.includes('value="' + type + '"'), "Post type option must exist: " + type);
  }
  includes(admin, /id="nonJobPostFields"/, "Non-job post types must have a dedicated dynamic fields area");
  includes(admin, /data-types="Admit Card\/Hall Ticket"/, "Admit card fields must be type-specific");
  includes(admin, /data-types="Result"/, "Result fields must be type-specific");
  includes(admin, /data-types="Answer Key"/, "Answer key fields must be type-specific");
  includes(admin, /data-types="Syllabus"/, "Syllabus fields must be type-specific");
  includes(admin, /data-types="Exam Timetable"/, "Timetable fields must be type-specific");
  includes(admin, /function syncPostType\(\)/, "Changing post type must update visible form fields");
  includes(admin, /TAMILAN_CAREERS_POST_FIELDS/, "Type-specific values must be persisted for edit mode");
  assert.ok(admin.includes('#nonJobPostFields [data-types]:not([hidden]) input[name^="type_"]'), "Only the currently selected post type fields must be serialized");
  includes(admin, /selectedPostType==='Government Job'&&status==='published'&&!(education||qualification)/, "Only job opportunities must require an education qualification before publishing");
});

test("Government Jobs directory lists all published exam update types as cards", () => {
  const listing = read("government-jobs.html");
  includes(listing, /function postType\(j\)/, "Directory must identify non-job update types from saved metadata");
  includes(listing, /TAMILAN_CAREERS_POST_TYPE/, "Directory must read the stored government post type");
  includes(listing, /postType\(j\)!=='Government Job'/, "Qualification filters must not hide non-job government updates");
  includes(listing, /typeBadge\.toUpperCase\(\)/, "Each non-job update card must show its post type");
  includes(listing, /government-job-details\.html\?id=/, "Every update card must open its individual public detail page");
  includes(listing, /Published Government Jobs & Updates/, "Directory heading must include government updates");
  assert.ok(!listing.includes("The table displays up to 10 records"), "Public listing must describe cards, not tables");
});

test("Government update type fields are not duplicated in Additional Information", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /combinedAdditionalInfo=\[typeMetadata,typeFieldsMetadata,existingAdditionalInfo,repeatableInfo\]/, "Type-specific fields must be stored once in the structured metadata");
});

test("Government Job directory can load an existing record into edit mode and update it in place", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /data-edit=/, "Each job record must expose an Edit action");
  includes(admin, /function editGovernmentJob\(r\)/, "Edit action must load the selected record into the existing form");
  includes(admin, /editingGovernmentJobId/, "Edit mode must retain the selected existing record ID");
  includes(admin, /db\.from\('government_jobs'\)\.update\(row\)\.eq\('id',editingGovernmentJobId\)/, "Saving edits must update the selected row rather than insert a duplicate");
  includes(admin, /root\.dataset\.options=options/, "Qualification options must be preserved while rebuilding qualification rows for editing");
  includes(admin, /editingGovernmentJobId=null/, "Reset or successful save must clear edit mode");
});

test("Government Job Post form provides a safe non-publishing preview", () => {
  const admin = read("super-admin-government-jobs.html");
  includes(admin, /id="previewJobPost"/, "Posting form must provide a Preview action");
  includes(admin, /id="jobPostPreviewDialog"/, "Preview must open in a dedicated dialog");
  includes(admin, /id="jobPostPreviewBody"/, "Preview must render the entered job details");
  includes(admin, /This preview does not save or publish the job/, "Preview must clearly state that it does not save or publish");
  includes(admin, /previewDialog\.showModal\(\)/, "Preview action must open the dialog");
  includes(admin, /content\.textContent=value/, "User-entered preview content must be rendered as text, not executable HTML");
});

test("Government Job Post supports repeatable vacancy, location, date, link, document and FAQ details", () => {
  const admin = read("super-admin-government-jobs.html");
  for (const id of ["vacancyBreakdown","jobLocations","importantDates","officialLinks","documents","jobFaqs"]) {
    includes(admin, new RegExp('data-repeat-group="'+id+'"'), id + " must have its own repeatable detail group");
  }
  includes(admin, /add-extra-row/, "Each detail group must provide an Add More control");
  includes(admin, /remove-extra-row/, "Additional detail rows must be removable");
  includes(admin, /collectRepeatableDetails\(\)/, "Additional details must be collected before saving");
  includes(admin, /combinedAdditionalInfo/, "Repeatable detail content must be preserved in the existing additional_info field");
  includes(admin, /allLocations/, "Additional locations must be preserved in the existing location field");
  includes(admin, /form\.addEventListener\('reset'/, "Reset must clear dynamically added rows");
});


test("all three Super Admin job save handlers re-check MFA and Blogger dashboard exposes core tools", () => {
  for (const file of [
    "super-admin-government-jobs.html",
    "super-admin-private-jobs.html",
    "super-admin-international-jobs.html",
  ]) {
    const html = read(file);
    includes(html, /tcRequireAdminMfa\(db\)/, `${file}: save handler must verify MFA before writing a job`);
  }
  const dashboard = read("super-admin-mangai.html");
  for (const [path, label] of [
    ["super-admin-job-intelligence.html", "AI Job Scanner"],
    ["super-admin-source-directory.html", "Source Directory"],
    ["super-admin-review-center.html", "Review Center"],
    ["super-admin-notifications.html", "Notifications"],
    ["super-admin-seo-intelligence.html", "SEO Intelligence"],
    ["super-admin-users.html", "Users"],
    ["super-admin-companies.html", "Companies"],
    ["super-admin-security.html", "Security"],
    ["super-admin-activity-logs.html", "Activity Logs"],
    ["super-admin-system-health.html", "System Health"],
  ]) {
    includes(dashboard, new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), `Blogger dashboard missing route: ${label}`);
  }
  includes(dashboard, /<details class=["']nav-group["']/, "Admin tools should stay grouped in a collapsible navigation section");
});


test("standalone Government, Private and International posting routes keep the form visible outside hidden page shells", () => {
  for (const file of [
    "super-admin-government-jobs.html",
    "super-admin-private-jobs.html",
    "super-admin-international-jobs.html",
  ]) {
    const html = read(file);
    includes(html, /body\.tc-posting-only main\.wrap\{display:block!important\}/, `${file}: posting-only mode must not hide the parent wrapper`);
    includes(html, /body\.tc-posting-only main\.wrap>:not\(#omPostWorkspace\)\{display:none!important\}/, `${file}: posting-only mode should hide siblings but retain the posting workspace`);
    includes(html, /id=["']omPostWorkspace["']/, `${file}: standalone posting workspace is required`);
    includes(html, /location\.hash===['"]#post['"]/, `${file}: #post route must activate standalone mode`);
  }
});


test("TC NOVA has isolated views, guest/member states, live Following/Voice/Alerts pages, and valid local routes", () => {
  const html = read("messages.html");
  for (const view of ["Home", "Chats", "Friends", "Following", "Groups", "Voice Messages", "Live", "Alerts", "Profile", "Settings"]) {
    assert.ok(html.includes('data-tab="' + view + '"'), "TC NOVA navigation must include " + view);
    assert.ok(html.includes('data-community-view="' + view + '"'), "TC NOVA must have a dedicated " + view + " content view");
  }
  includes(html, /async function loadFollowing\(/, "Following must load actual followed profiles");
  includes(html, /async function loadVoiceMessages\(/, "Voice Messages must load recent private voice notes");
  includes(html, /id="tcAlertsView"/, "Alerts must have a full-page Community view");
  includes(html, /GUEST PREVIEW/, "Unauthenticated visitors must be identified as guests");
  includes(html, /SIGNED IN/, "Existing signed-in accounts must be identified as members");
  includes(html, /job-seeker-auth\.html\?next=messages\.html&mode=login/, "Community sign-in must reuse the existing TAMILAN CAREERS account");
  includes(html, /no video uploads, recordings or replays are stored/i, "Live video must remain unrecorded");
  assert.doesNotMatch(html, /href=["']\/?(?:jobs|alerts|account)\.html/, "Community navigation must not point to missing legacy routes");
  const localLinks = [...html.matchAll(/\bhref=["']([^"'#]+)["']/g)].map(match => match[1]);
  for (const href of localLinks) {
    if (/^(?:https?:|mailto:|tel:|javascript:)/i.test(href)) continue;
    const target = href.split("?")[0].replace(/^\/+/, "");
    if (target) assert.ok(existsSync(resolve(root, target)), "TC NOVA local link must resolve: " + href);
  }
});


test("homepage loads the final demo visual layer after legacy theme styles", () => {
  const homepage = read("index.html");
  const visual = read("tc-demo-live-polish.css");
  includes(homepage, /tc-demo-live-polish\.css\?v=20261218-2/, "Homepage must load the final cache-busted visual layer");
  includes(visual, /#faf7ff/, "Demo lavender background palette must be present");
  includes(visual, /#6d28d9/, "Demo purple brand palette must be present");
  includes(visual, /@keyframes tcDemoRise/, "Demo entrance animation must be present");
  includes(visual, /@keyframes tcDemoOrbit/, "Demo hero orbit animation must be present");
});

test("service worker invalidates the previous cached website shell", () => {
  const worker = read("service-worker.js");
  includes(worker, /CACHE_NAME = ["']tamilan-careers-shell-v3-demo-refresh["']/, "Demo visual refresh must advance the service-worker cache version");
  includes(worker, /keys\.filter\(key => key !== CACHE_NAME\)/, "Service worker activation must remove older cached shells");
});


test("TAMILAN CAREERS homepage stays separate from TC NOVA while legacy preview redirects", () => {
  const homepage = read("index.html");
  assert.ok(!homepage.includes('href="/messages.html"'), "TAMILAN CAREERS homepage must not embed or link to the separate TC NOVA community");
  assert.ok(!homepage.includes("TC NOVA Community"), "TAMILAN CAREERS homepage must remain government-careers focused");
  assert.ok(!homepage.includes("community-preview.html"), "Homepage must not link to the legacy Community Preview");
  const legacy = read("community-preview.html");
  assert.ok(legacy.includes('window.location.replace("messages.html"'), "Legacy Community Preview URL must redirect to TC NOVA");
  assert.ok(legacy.includes('href="messages.html"'), "Legacy Community Preview must provide a fallback link to TC NOVA");
});


test("sensitive Super Admin read RPCs require the AAL2 MFA guard", () => {
  const migration = read("supabase/migrations/20261215152943_require_mfa_for_admin_summary_and_translation_audit.sql");
  for (const functionName of ["get_blogger_admin_summary", "get_blogger_email_delivery_status", "tc_admin_list_translation_audit"]) {
    const start = migration.indexOf("function public." + functionName);
    assert.notEqual(start, -1, "Migration must redefine " + functionName);
    const body = migration.slice(start, migration.indexOf("$$;", start));
    assert.ok(body.includes("private.require_super_admin_mfa()"), functionName + " must enforce AAL2 Super Admin MFA");
  }
});
