import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = process.cwd();
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const file = resolve(root, relative);
    if (file !== root && !file.startsWith(root + sep)) throw new Error("Path traversal blocked");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});

const autoQueueMigration = await readFile(resolve(root, "supabase/migrations/20261202190000_plan6_auto_queue_new_tamil_jobs.sql"), "utf8");
assert.match(autoQueueMigration, /after insert on public\.government_jobs/i, /after insert on public\\.government_jobs/i, "new Government jobs should be checked by an insert trigger");
assert.match(autoQueueMigration, /after insert on public\.private_jobs/i, /after insert on public\\.private_jobs/i, "new Private jobs should be checked by an insert trigger");
assert.match(autoQueueMigration, /government_scope[^\n]*state/i, /government_scope[^\\n]*state/i, "Government queue must be limited to State Government scope");
assert.match(autoQueueMigration, /tamil nadu|tamilnadu/i, /tamil nadu|tamilnadu/i, "regional queue must explicitly identify Tamil Nadu");
assert.match(autoQueueMigration, /translation_status[^\n]*draft/i, /translation_status[^\\n]*draft/i, "automatic queue entries must start as drafts");
assert.match(autoQueueMigration, /'ta',[^\n]*'\{\}'::jsonb/i, /'ta',[^\\n]*'\\{\\}'::jsonb/i, "automatic queue entries must not invent translated text");
assert.match(autoQueueMigration, /to_jsonb\(new\)/i, /to_jsonb\\(new\\)/i, "automatic queue entries must preserve the complete inserted source snapshot");
assert.match(autoQueueMigration, /on conflict \(job_id, language_code\) do nothing/i, /on conflict \\(job_id, language_code\\) do nothing/i, "retrying queue creation must not duplicate translations");
assert.match(autoQueueMigration, /does NOT translate or publish content/i, /does NOT translate or publish content/i, "migration must clearly document that it does not translate or publish");
assert.doesNotMatch(autoQueueMigration, /update public\.(government_jobs|private_jobs)/i, /update public\\.(government_jobs|private_jobs)/i, "automatic queue migration must never rewrite original job rows");

const adminPages = (await readdir(root)).filter((name) => name.startsWith("super-admin") && name.endsWith(".html"));
assert.ok(adminPages.length >= 20, "Super Admin page inventory should be present");
for (const name of adminPages) {
  const html = await readFile(resolve(root, name), "utf8");
  if (name === "super-admin-tamil-translations.html") {
    assert.match(html, /<html lang="en">/i, name + " should declare the English-only admin interface");
    assert.doesNotMatch(html, /admin-language[.]js|data-lang-choice|data-ui-lang|language-toggle/, name + " must not expose a language switch");
  } else {
    assert.match(html, /admin-language[.]js/, name + " should load the shared English-only admin language normalizer");
  }
}

const privateJobsPage = await readFile(resolve(root, "private-jobs.html"), "utf8");
assert.match(privateJobsPage, /function translatedSearchValue\(j,key,fallback\)/, "private job filters should read approved Tamil translations");
const governmentJobsPage = await readFile(resolve(root, "government-jobs.html"), "utf8");
assert.ok(governmentJobsPage.includes('src="tamil-regional-content.js?v=1"'), "all-government listings should load the regional Tamil helper");
assert.ok(governmentJobsPage.includes("TCTamil.loadApprovedTranslations(sb,'government_job_translations',tnIds)"), "all-government listings should load only approved Tamil Nadu government translations");
assert.ok(governmentJobsPage.includes("function approvedTamil(j,key,fallback)"), "all-government listings should localize eligible Tamil Nadu government rows");
assert.ok(governmentJobsPage.includes("translated.education_level"), "government qualification filters should include approved translated education levels");
assert.match(privateJobsPage, /searchValues\(j,\['education_level','qualification_tags'\]\)/, "qualification filters should match translated and original qualification values");
assert.match(privateJobsPage, /searchValues\(j,\['education_level','job_title','description','qualification_tags','required_skills'\]\)/, "trade filters should search translated and original job fields");
assert.match(privateJobsPage, /searchValues\(j,\['job_title'\]\)/, "role filters should match translated job titles");
const governmentJobDetailsPage = await readFile(resolve(root, "government-job-details.html"), "utf8");
assert.ok(governmentJobDetailsPage.includes('src="tamil-regional-content.js?v=1"'), "government job details should load the regional Tamil helper");
assert.ok(governmentJobDetailsPage.includes("window.TCTamil.isTamilNaduGovernment(j)"), "only Tamil Nadu state government job details should enter Tamil mode");
assert.ok(governmentJobDetailsPage.includes("window.TCTamil.loadApprovedTranslations(sb,'government_job_translations',[j.id])"), "government job details should load the approved translation for the selected job");
assert.ok(governmentJobDetailsPage.includes("window.TCTamil.localizeStatic(document.body)"), "Tamil government job details should localize static headings and action labels after rendering");
assert.ok(governmentJobDetailsPage.includes("apply=url(j.application_url,true)"), "government job details should retain the original official application URL");
assert.ok(!governmentJobDetailsPage.includes("'application_url','official_notification_url'"), "translation fields must not overwrite official application or notification URLs");
assert.ok(governmentJobDetailsPage.includes("const missingTamil='தமிழ் மொழிபெயர்ப்பு சரிபார்ப்பில் உள்ளது'"), "Tamil Nadu government details should use a Tamil review-pending fallback instead of leaking untranslated English");
assert.ok(governmentJobDetailsPage.includes("const tamilFields=['job_title','department_name','employer_name','location','job_category','education_level','qualification_tags','description','age_limit','age_relaxation','application_fee','notification_number','selection_process','how_to_apply','additional_info','experience_requirement','recruitment_authority','government_category','job_type_label']"), "government detail translation coverage should include all public-facing job information fields");
assert.ok(governmentJobDetailsPage.includes("const hasSourceValue=v=>Array.isArray(v)?v.length>0:typeof v==='string'?v.trim().length>0:v!==null&&v!==undefined"), "Tamil pending labels should only appear when the original source actually contains that field");
assert.ok(governmentJobDetailsPage.includes("else if(hasSourceValue(j[k]))j[k]=k==='qualification_tags'?[missingTamil]:missingTamil"), "fields absent from the original notice should not be falsely marked as untranslated");
assert.ok(governmentJobDetailsPage.includes("apply=url(j.application_url,true)"), "the apply action should continue to use the original application URL after Tamil localization");
const tamilRegionalHelper = await readFile(resolve(root, "tamil-regional-content.js"), "utf8");
for (const label of ["Apply Online", "View Official Notification PDF", "Job Overview", "Share This Job", "Important: Read the official notification carefully and confirm eligibility, dates and application instructions on the recruiting authority website before applying."]) {
  assert.ok(tamilRegionalHelper.includes("'" + label + "'"), "Tamil regional labels should include: " + label);
}
for (const qualificationPage of ["8th-pass-government-jobs.html","10th-pass-government-jobs.html","12th-pass-government-jobs.html","iti-government-jobs.html","diploma-government-jobs.html","degree-government-jobs.html"]) {
  const html = await readFile(resolve(root, qualificationPage), "utf8");
  assert.ok(html.includes('src="tamil-regional-content.js?v=1"'), qualificationPage + " should load the regional Tamil helper");
  assert.ok(html.includes("loadApprovedTranslations(sb,'government_job_translations',tnIds)"), qualificationPage + " should load approved translations for Tamil Nadu government jobs");
  assert.ok(html.includes("const translatedTags="), qualificationPage + " should include translated qualification tags in matching");
  assert.ok(html.includes("translated.education_level"), qualificationPage + " should include translated education levels in matching");
  assert.ok(/[\\u0B80-\\u0BFF]/.test(html), qualificationPage + " should include Tamil qualification aliases for translated tags");
  assert.ok(html.includes("function displayQualification(j)"), qualificationPage + " should display approved translated qualification values");
  assert.ok(html.includes("tamilValue(j,'job_title'"), qualificationPage + " should display Tamil Nadu job titles in Tamil");
  assert.ok(html.includes("tamilJob(j)?'விவரங்கள்':'View'"), qualificationPage + " should localize the Tamil Nadu job detail link");
  assert.ok(html.includes("தமிழ் மொழிபெயர்ப்பு சரிபார்ப்பில் உள்ளது"), qualificationPage + " should not silently fall back to English when an approved Tamil field is missing");
  assert.ok(html.includes("date(j.application_deadline,tamilJob(j))"), qualificationPage + " should format Tamil Nadu deadlines using Tamil locale");
}
const allStateJobsPage = await readFile(resolve(root, "state-government-jobs.html"), "utf8");
assert.ok(allStateJobsPage.includes("tamil-regional-content.js?v=1"), "all-state government directory should load regional Tamil helper");
assert.ok(allStateJobsPage.includes("loadApprovedTranslations(sb,'government_job_translations',tnIds)"), "all-state government directory should load approved Tamil Nadu translations");
assert.ok(allStateJobsPage.includes("tamilValue(j,'job_title'"), "all-state government directory should localize Tamil Nadu job rows");
const tamilNaduInfoPage = await readFile(resolve(root, "tamil-nadu-government-jobs.html"), "utf8");
assert.match(tamilNaduInfoPage, /<html lang="ta">/i, "Tamil Nadu government information page should declare Tamil");
assert.ok(tamilNaduInfoPage.includes("தமிழ்நாடு அரசு வேலைவாய்ப்புகள்"), "Tamil Nadu government information page should render Tamil content");
const stateJobsPage = await readFile(resolve(root, "state-jobs.html"), "utf8");
assert.ok(stateJobsPage.includes("const translated=tamilTranslations?.[job.id]||{}"), "Tamil Nadu government filters should read approved per-job translations");
assert.ok(stateJobsPage.includes("const translatedTagValue=translated.qualification_tags"), "government qualification filters should include translated qualification tags");
assert.ok(stateJobsPage.includes("const education=[job.education_level,translated.education_level]"), "government qualification filters should match translated education levels and original source values");
assert.ok(stateJobsPage.includes("return tagMatch||educationMatch"), "government qualification filters should preserve either original or translated matches");
assert.ok(stateJobsPage.includes("'10ஆம் வகுப்பு'") && stateJobsPage.includes("'பட்டப்படிப்பு'"), "Tamil Nadu qualification filters should recognize Tamil translated qualification names");

const supabaseStub = `
window.supabase = {
  createClient: () => {
    const query = new Proxy({}, {
      get(_target, key) {
        if (key === "then") return (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject);
        if (key === "single" || key === "maybeSingle") return async () => ({ data: null, error: null });
        return () => query;
      }
    });
    return {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        getUser: async () => ({ data: { user: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signOut: async () => ({ error: null })
      },
      from: () => query,
      rpc: async () => ({ data: null, error: null })
    };
  }
};
`;

let browser;
try {
  await new Promise((resolve) => server.listen(4173, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("http://127.0.0.1:4173/")) return route.continue();
    if (url.includes("@supabase/supabase-js")) {
      return route.fulfill({ status: 200, contentType: "application/javascript", body: supabaseStub });
    }
    if (/\.(?:js)(?:\?|$)/i.test(url)) {
      return route.fulfill({ status: 200, contentType: "application/javascript", body: "" });
    }
    return route.abort();
  });

  const page = await context.newPage();
  const load = async (path) => {
    const response = await page.goto("http://127.0.0.1:4173/" + path, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200, path + " should load successfully");
    await page.locator("body").waitFor();
  };

  for (const path of [
    "index.html", "government-jobs.html", "private-jobs.html", "international-jobs.html",
    "job-seeker-auth.html", "employer-auth.html", "company-job-portal.html",
    "apply-private-job.html", "apply-international-job.html", "mangai-control-center.html",
    "8th-pass-government-jobs.html", "10th-pass-government-jobs.html", "12th-pass-government-jobs.html",
    "iti-government-jobs.html", "diploma-government-jobs.html", "degree-government-jobs.html",
    "state-government-jobs.html", "tamil-nadu-government-jobs.html"
  ]) {
    await load(path);
    const title = await page.title();
    assert.ok(title.length > 0, path + " should have a page title");
    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
    assert.match(viewport || "", /width=device-width/i, path + " should declare a mobile viewport");
  }

  for (const [path, portalName] of [
    ["job-seeker-auth.html", "Job Seeker"],
    ["employer-auth.html", "Employer"]
  ]) {
    await load(path);
    await page.locator("#loginForm").waitFor({ state: "visible" });
    await page.locator("#registerTab").click();
    await page.locator("#registerForm").waitFor({ state: "visible" });
    await page.locator("#loginForm").waitFor({ state: "hidden" });
    await page.locator("#fullName").fill("Regression Test");
    await page.locator("#registerEmail").fill("regression@example.test");
    await page.locator("#registerPassword").fill("StrongPass123");
    await page.locator("#confirmPassword").fill("DifferentPass123");
    await page.locator("#registerBtn").click();
    await page.locator("#notice").waitFor({ state: "visible" });
    assert.match(await page.locator("#notice").innerText(), /Passwords do not match/i, portalName + " password mismatch validation should run before any network submission");
    await page.locator('[data-toggle="registerPassword"]').click();
    assert.equal(await page.locator("#registerPassword").getAttribute("type"), "text", portalName + " password visibility control should work");
    await page.locator("#loginTab").click();
    await page.locator("#loginForm").waitFor({ state: "visible" });
  }

  for (const [path, guardId] of [
    ["company-job-portal.html", "#authGuard"],
    ["apply-private-job.html", "#guard"],
    ["apply-international-job.html", "#guard"]
  ]) {
    await load(path);
    await page.locator(guardId).waitFor({ state: "visible" });
  }

  for (const [path, expected] of [
    ["government-jobs.html", /Government Jobs/i],
    ["private-jobs.html", /Private Jobs/i],
    ["international-jobs.html", /International Jobs/i]
  ]) {
    await load(path);
    assert.match(await page.locator("body").innerText(), expected, path + " should identify its market");
  }

  await load("tests/browser/admin-language-fixture.html");
  await page.waitForFunction(() => document.documentElement.lang === "en" && document.querySelector("h1")?.innerText === "Activity Logs");
  assert.equal(await page.locator(".tc-admin-language, .language-toggle, [data-lang-choice], [data-ui-lang]").count(), 0, "all legacy Tamil/English language controls must be removed");
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "admin interface must default to English");
  assert.equal(await page.locator("h1").innerText(), "Activity Logs", "Tamil source labels should be normalized to English");
  assert.equal(await page.locator("input").getAttribute("placeholder"), "Search", "input placeholders should be normalized to English");
  assert.match(await page.locator("main p").innerText(), /Audit events are automatically captured/, "mixed-language help text should be normalized to English");

  await load("super-admin-tamil-translations.html");
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "Tamil translation workspace admin controls must remain English");
  assert.equal(await page.locator(".language-toggle, [data-lang-choice], [data-ui-lang], .tc-admin-language").count(), 0, "Tamil translation workspace must not expose a language switch");

  await context.close();
  console.log("Browser smoke checks passed: 18 page loads, mobile viewport declarations, student/employer auth tabs, password mismatch validation, password visibility, protected account/application guards, market labels, and English-only Super Admin UI with legacy language controls removed.");
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
