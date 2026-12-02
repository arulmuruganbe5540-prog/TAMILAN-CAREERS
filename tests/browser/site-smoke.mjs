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

const adminPages = (await readdir(root)).filter((name) => name.startsWith("super-admin") && name.endsWith(".html"));
assert.ok(adminPages.length >= 20, "Super Admin page inventory should be present");
for (const name of adminPages) {
  const html = await readFile(resolve(root, name), "utf8");
  assert.match(html, /admin-language[.]js|data-lang-choice|data-ui-lang/, name + " should expose Tamil and English language support");
}

const supabaseStub = `
window.__TC_TEST_DATA = {
  government_jobs: Array.from({ length: 12 }, (_, i) => ({
    id: "gov-" + (i + 1),
    job_title: "Government Test Job " + (i + 1),
    government_scope: i < 6 ? "central" : "state",
    government_category: i < 6 ? "Central Government" : "Tamil Nadu Government",
    state_name: i < 6 ? "Central" : "Tamil Nadu",
    education_level: i % 2 === 0 ? "10th Pass" : "Degree",
    qualification_tags: [i % 2 === 0 ? "10th Pass" : "Degree"],
    vacancies: 10,
    application_deadline: null,
    description: "Isolated browser test fixture"
  })),
  private_jobs: Array.from({ length: 12 }, (_, i) => ({
    id: "private-" + (i + 1),
    job_title: "Private Test Job " + (i + 1),
    employer_name: "Test Employer",
    location: "Salem",
    education_level: "Degree",
    qualification_tags: ["Degree"],
    application_deadline: null,
    application_url: "https://employer.example/careers"
  })),
  international_jobs: Array.from({ length: 12 }, (_, i) => ({
    id: "international-" + (i + 1),
    job_title: "International Test Job " + (i + 1),
    employer_name: "Test Global Employer",
    country_name: "Germany",
    location: "Berlin",
    education_level: "Degree",
    qualification_tags: ["Degree"],
    application_deadline: null,
    application_url: "https://employer.example/careers"
  }))
};
window.supabase = {
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: async () => ({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null })
    },
    from: (table) => {
      const query = new Proxy({}, {
        get(_target, key) {
          if (key === "then") return (resolve, reject) =>
            Promise.resolve({ data: window.__TC_TEST_DATA[table] || [], error: null }).then(resolve, reject);
          if (key === "single" || key === "maybeSingle") return async () => ({ data: null, error: null });
          return () => query;
        }
      });
      return query;
    },
    rpc: async () => ({ data: null, error: null })
  })
};
`;

let browser;
try {
  await new Promise((resolve) => server.listen(4173, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 });
  await context.addInitScript(() => localStorage.setItem("tc_admin_language", "ta")); // legacy default must not override the new English default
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

  const allHtmlPages = (await readdir(root)).filter((name) => name.endsWith(".html"));
  const responsiveViewports = [
    { name: "mobile", width: 390, height: 844 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "desktop", width: 1366, height: 900 }
  ];
  for (const viewportSize of responsiveViewports) {
    await page.setViewportSize({ width: viewportSize.width, height: viewportSize.height });
    for (const htmlPath of allHtmlPages) {
      await load(htmlPath);
      assert.ok((await page.title()).trim().length > 0, htmlPath + " should have a non-empty page title");
      const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
      assert.match(viewport || "", /width=device-width/i, htmlPath + " should declare a mobile viewport");
      const overflow = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        offenders: Array.from(document.querySelectorAll("body *")).map((el) => {
          const rect = el.getBoundingClientRect();
          return { tag: el.tagName, id: el.id, className: typeof el.className === "string" ? el.className : "", left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
        }).filter((item) => item.right > document.documentElement.clientWidth + 1 || item.left < -1).slice(-20)
      }));
      assert.ok(
        overflow.document <= overflow.viewport + 1 && overflow.body <= overflow.viewport + 1,
        htmlPath + " has horizontal page overflow at " + viewportSize.name + " (" + JSON.stringify(overflow) + ")"
      );
    }
  }

  for (const path of [
    "index.html", "government-jobs.html", "private-jobs.html", "international-jobs.html",
    "job-seeker-auth.html", "employer-auth.html", "company-job-portal.html",
    "apply-private-job.html", "apply-international-job.html", "mangai-control-center.html"
  ]) {
    await load(path);
    const title = await page.title();
    assert.ok(title.length > 0, path + " should have a page title");
    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
    assert.match(viewport || "", /width=device-width/i, path + " should declare a mobile viewport");
  }

  await load("government-jobs.html");
  await page.locator("#jobsBody tr").first().waitFor();
  assert.equal(await page.locator("#jobsBody tr").count(), 10, "Government listing should show 10 jobs per page");
  assert.match(await page.locator("#pager").innerText(), /Page 1 of 2.*12 records/, "Government listing should show pagination for 12 fixture jobs");
  await page.locator("#next").click();
  assert.equal(await page.locator("#jobsBody tr").count(), 2, "Government page two should show the remaining two jobs");
  await page.locator("#prev").click();
  await page.locator("#governmentTypeFilter").selectOption("central");
  assert.equal(await page.locator("#jobsBody tr").count(), 6, "Government type filter should isolate central-government jobs");
  await page.locator("#qualificationFilter").selectOption("10th Pass");
  assert.equal(await page.locator("#jobsBody tr").count(), 3, "Government qualification filter should narrow central jobs");

  for (const [marketPath, rowSelector, pagerSelector, expectedTitle] of [
    ["private-jobs.html", "#latestRows tr", "#latestPager", "Private Test Job"],
    ["international-jobs.html", "#latestRows tr", "#latestPager", "International Test Job"]
  ]) {
    await load(marketPath);
    await page.locator(rowSelector).first().waitFor();
    assert.equal(await page.locator(rowSelector).count(), 10, marketPath + " should show 10 jobs per page");
    assert.ok((await page.locator(rowSelector).first().innerText()).includes(expectedTitle), marketPath + " should render its own market fixture");
    await page.locator(pagerSelector + " button").filter({ hasText: "Next" }).click();
    assert.equal(await page.locator(rowSelector).count(), 2, marketPath + " page two should show the remaining two jobs");
    assert.match(await page.locator(pagerSelector).innerText(), /Page 2 of 2/, marketPath + " should update its page indicator");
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
  await page.locator(".tc-admin-language").waitFor({ state: "visible" });
  assert.equal(await page.locator(".language-toggle, [data-lang-choice], [data-ui-lang]").count(), 0, "legacy language controls should be removed in favor of one shared switch");
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "admin language should default to English");
  assert.equal(await page.locator("h1").innerText(), "Activity Logs", "English interface should be the default");
  await page.locator('.tc-admin-language button[data-lang="ta"]').click();
  assert.equal(await page.locator("html").getAttribute("lang"), "ta", "Tamil language switch should update the document language");
  assert.equal(await page.locator("h1").innerText(), "செயல்பாட்டு பதிவுகள்", "Tamil switch should translate English labels");
  assert.equal(await page.locator("input").getAttribute("placeholder"), "தேடல்", "Tamil switch should translate input placeholders");
  assert.match(await page.locator("main p").innerText(), /Audit நிகழ்வுகள்/, "Tamil switch should translate mixed-language help text");
  await page.locator('.tc-admin-language button[data-lang="en"]').click();
  assert.equal(await page.locator("h1").innerText(), "Activity Logs", "English switch should restore the default English labels");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".tc-admin-language").waitFor({ state: "visible" });
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "English preference should persist across page reloads");

  await context.close();
  console.log("Browser smoke checks passed: all HTML pages at mobile/tablet/desktop widths with no root horizontal overflow, student/employer auth tabs, password mismatch validation, password visibility, protected account/application guards, market labels, and English-default / Tamil admin language switching with persistent preference across the Super Admin page inventory.");
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
