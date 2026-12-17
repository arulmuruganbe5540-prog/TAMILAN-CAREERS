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
window.supabase = {
  createClient: () => {
    const governmentFixture = {
      id: "11111111-1111-4111-8111-111111111111",
      status: "published",
      job_title: "திருவாரூர் DCPU ஆதரவு நபர் வேலைவாய்ப்பு 2026",
      department_name: "மாவட்ட குழந்தைகள் பாதுகாப்பு அலகு",
      government_category: "State Government",
      state_name: "Tamil Nadu",
      location: "திருவாரூர், தமிழ்நாடு",
      vacancies: 20,
      qualification_tags: ["குழந்தைகள் பாதுகாப்பு", "சமூகப் பணி"],
      application_deadline: "2026-12-17T12:15:00.000Z",
      how_to_apply: "Offline application by post / courier",
      official_notification_url: "https://tiruvarur.nic.in/notice/applications-are-invited-for-support-person-dcpu/",
      salary_min: null,
      salary_max: null,
      description: "Mock job fixture for browser regression testing only."
    };
    const privateFixture = {
      id: "22222222-2222-4222-8222-222222222222",
      status: "published",
      job_title: "Software Engineer – Salem",
      employer_name: "Example Technologies",
      location: "Salem, Tamil Nadu",
      workplace_type: "Hybrid",
      employment_type: "Full-time",
      vacancies: 5,
      education_level: "B.E. / B.Tech / Any relevant degree",
      qualification_tags: ["Computer Science", "Information Technology"],
      salary_min: 30000,
      salary_max: 45000,
      salary_currency: "INR",
      salary_period: "month",
      application_deadline: "2027-01-15T18:30:00.000Z",
      application_url: "https://careers.example.com/jobs/software-engineer",
      official_website_url: "https://careers.example.com",
      description: "Mock private job fixture for browser regression testing only.",
      how_to_apply: "Apply through the employer's official careers page."
    };
    const internationalFixture = {
      id: "33333333-3333-4333-8333-333333333333",
      status: "published",
      job_title: "Registered Nurse",
      employer_name: "Example Health Group",
      country_name: "United Arab Emirates",
      location: "Dubai, UAE",
      job_sector: "Healthcare",
      workplace_type: "On-site",
      employment_type: "Full-time",
      vacancies: 12,
      education_level: "B.Sc Nursing",
      qualification_tags: ["Nursing", "Valid professional registration"],
      salary_min: 5000,
      salary_max: 7000,
      salary_currency: "AED",
      salary_period: "month",
      application_deadline: "2027-02-15T18:30:00.000Z",
      application_url: "https://careers.example.org/jobs/registered-nurse",
      official_website_url: "https://careers.example.org",
      visa_sponsorship_available: true,
      visa_type: "Employment visa",
      work_permit: "Employer-sponsored",
      description: "Mock international job fixture for browser regression testing only.",
      how_to_apply: "Apply through the employer's official careers page."
    };
    return {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        getUser: async () => ({ data: { user: null }, error: null }),
        onAuthStateChange: (callback) => { window.__authCallbacks = window.__authCallbacks || []; window.__authCallbacks.push(callback); return { data: { subscription: { unsubscribe() {} } } }; },
        signOut: async () => ({ error: null })
      },
      from: (table) => {
        const query = new Proxy({}, {
          get(_target, key) {
            if (key === "then") return (resolve, reject) => Promise.resolve({ data: table === "government_jobs" ? [governmentFixture] : [], error: null }).then(resolve, reject);
            if (key === "single" || key === "maybeSingle") return async () => ({
              data: table === "government_jobs" ? governmentFixture : table === "private_jobs" ? privateFixture : table === "international_jobs" ? internationalFixture : null,
              error: null
            });
            return () => query;
          }
        });
        return query;
      },
      rpc: async () => ({ data: null, error: null }),
      channel: () => { const channel = { on() { return channel; }, subscribe() { return channel; } }; return channel; },
      removeChannel: async () => ({ error: null }),
      functions: { invoke: async () => ({ data: { restricted: false }, error: null }) },
      storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://example.test/voice-note.webm" }, error: null }) }) }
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
    if (url.includes("tamil-regional-content.js")) return route.fulfill({ status: 200, contentType: "application/javascript", body: "" });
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

  // Velai Vaasal: exercise the actual noindex government-only preview on a 390px viewport.
  const velaiPreviewErrors = [];
  const captureVelaiPreviewError = (error) => velaiPreviewErrors.push(error.message);
  page.on("pageerror", captureVelaiPreviewError);
  await load("preview/velai-vasal-demo-reference.html");
  await page.waitForFunction(() => document.querySelector("#app")?.children.length > 0);
  assert.match(await page.title(), /^TAMILAN CAREERS$/i, "Preview should set the branded runtime page title");
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex,nofollow");
  assert.match(await page.locator("body").innerText(), /TAMILAN CAREERS/i);
  assert.equal(await page.locator('select[name="t"] option').count(), 1, "Velai Vaasal public search should expose Government Jobs only");
  assert.equal(await page.locator('a[href="#private"], a[href="#intl"]').count(), 0, "Private and International markets must not appear in public navigation");
  assert.equal(await page.locator('script[src*="adsbygoogle"], ins.adsbygoogle').count(), 0, "Preview must not load AdSense or show ad widgets");
  // Exercise the actual mobile navigation control and confirm it routes to Government Jobs.
  const velaiMenu = page.locator('button[data-a="burger"]');
  assert.ok(await velaiMenu.isVisible(), "Mobile navigation menu button should be visible");
  await velaiMenu.click();
  assert.ok(await page.locator("#nav").isVisible(), "Mobile navigation should expand when the menu is tapped");
  await page.locator('#nav a[href="#govt"]').click();
  await page.waitForFunction(() => location.hash === "#govt");
  await page.locator('button[data-k="f.govtTab"]').first().waitFor({ state: "visible" });
  assert.equal(await page.locator("#tc-site-language").count(), 1, "Government Jobs page should expose the shared Tamil / English language switch");\n  assert.equal(await page.locator("#tc-site-language").inputValue(), "ta", "Tamil should be the default public language");
  await page.waitForFunction(() => !document.querySelector("#nav")?.classList.contains("open"));
  assert.ok(await page.locator("#nav").isHidden(), "Selecting a navigation item should close the mobile menu");

  // The Government Jobs Apply action must open the official application/notification URL, never a demo URL.
  await page.evaluate(() => { location.hash = "#job-1"; });
  await page.locator('button[data-a="apply"][data-id="1"]').waitFor({ state: "visible" });
  await page.evaluate(() => {
    window.__openedExternal = null;
    window.open = (url) => { window.__openedExternal = String(url); return null; };
  });
  await page.locator('button[data-a="apply"][data-id="1"]').click();
  assert.equal(await page.evaluate(() => window.__openedExternal), "https://tiruvarur.nic.in/notice/applications-are-invited-for-support-person-dcpu/", "Government Apply should open the official notification URL from the published job record");

  // Guest protection: saving a published job or recording an application must route to secure seeker sign-in.
  await page.evaluate(() => { location.hash = "#job-1"; });
  await page.waitForSelector('button[data-a="save"][data-id="1"]');
  await page.locator('button[data-a="save"][data-id="1"]').click();
  await page.waitForFunction(() => location.hash === "#seeker");
  await page.locator('form[data-f="seekLogin"]').waitFor({ state: "visible" });
  assert.ok(await page.locator('form[data-f="seekLogin"]').isVisible(), "Guest Save Job should route to the secure seeker login form");
  await page.evaluate(() => { location.hash = "#job-1"; });
  await page.waitForSelector('button[data-a="markApplied"][data-id="1"]');
  await page.locator('button[data-a="markApplied"][data-id="1"]').click();
  await page.waitForFunction(() => location.hash === "#seeker");
  await page.locator('form[data-f="seekLogin"]').waitFor({ state: "visible" });
  assert.ok(await page.locator('form[data-f="seekLogin"]').isVisible(), "Guest application-history action should route to the secure seeker login form");

  const velaiMobileWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  assert.ok(velaiMobileWidth.page <= velaiMobileWidth.viewport, "Velai Vaasal preview should not overflow horizontally on a 390px mobile viewport");
  // Re-check the same preview at a desktop viewport to catch wide-layout regressions.
  await page.setViewportSize({ width: 1440, height: 1000 });
  const velaiDesktopWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  assert.ok(velaiDesktopWidth.viewport >= 1280, "Desktop viewport should be applied for the wide-layout check");
  assert.ok(velaiDesktopWidth.page <= velaiDesktopWidth.viewport, "Velai Vaasal preview should not overflow horizontally on a 1440px desktop viewport");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(velaiPreviewErrors.length, 0, "Velai Vaasal preview should render without uncaught JavaScript errors");
  page.off("pageerror", captureVelaiPreviewError);

  // The legacy Community Preview URL must now route directly to the real TC NOVA page.
  await load("community-preview.html");
  await page.waitForURL("**/messages.html");
  assert.match(await page.title(), /TC NOVA/i);
  assert.match(await page.locator("body").innerText(), /TC NOVA · YOUR CAREER NETWORK/i);

  // TC NOVA: exercise guest/member states and every community-only navigation view.
  const tcNovaErrors = [];
  page.on("pageerror", (error) => tcNovaErrors.push(error.message));
  await load("messages.html");
  await page.waitForFunction(() => document.querySelector("#currentStatus")?.textContent.includes("Browse public community updates"));
  await page.waitForFunction(() => document.querySelector("#tcVoiceRecord")?.disabled === true);
  assert.match(await page.title(), /TC NOVA/i);
  assert.equal(await page.locator(".tc-community-nav [data-tab]").count(), 10, "TC NOVA mobile navigation should expose all ten community sections");
  assert.match(await page.locator(".demo-pill").textContent(), /GUEST PREVIEW/);
  assert.ok(await page.locator("#createAccountLink").isVisible(), "Guests should see the existing account registration route");
  assert.ok(await page.locator("#tcPostBody").isHidden(), "Guests must not see the post composer");
  assert.ok(await page.locator("#tcGuestPostNotice").isVisible(), "Guests should see a clear sign-in prompt");
  assert.ok(await page.locator("#tcVoiceRecord").isDisabled(), "Guests must not be able to start a voice recording");
  const nav = page.locator(".tc-community-nav");
  await nav.locator('[data-tab="Profile"]').click();
  assert.ok(await page.locator("#tcOwnProfile").isVisible(), "Profile menu should open the community profile panel, not the job account");
  assert.ok(await page.locator("#tcFeed").isHidden(), "Profile view must not show the Home feed");
  await nav.locator('[data-tab="Settings"]').click();
  assert.ok(await page.locator("#tcSettingsPanel").isVisible(), "Settings menu should open the community settings panel");
  assert.ok(await page.locator("#tcSettingsGuest").isVisible(), "Guest settings should request sign-in");
  assert.ok(await page.locator("#tcFeed").isHidden(), "Settings view must not show Home content");
  await nav.locator('[data-tab="Friends"]').click();
  assert.ok(await page.locator("#tcFriendPanel").isVisible(), "Friends view should show friend requests");
  assert.ok(await page.locator("#friends").isVisible(), "Friends view should show member discovery");
  assert.ok(await page.locator("#tcFeed").isHidden(), "Friends view must not show Home content");
  await nav.locator('[data-tab="Following"]').click();
  assert.ok(await page.locator("#tcFollowingView").isVisible(), "Following should open its own view");
  assert.match(await page.locator("#tcFollowingList").innerText(), /Sign in/);
  await nav.locator('[data-tab="Voice Messages"]').click();
  assert.ok(await page.locator("#tcVoiceMessagesView").isVisible(), "Voice Messages should open its own view");
  assert.match(await page.locator("#tcVoiceMessageList").innerText(), /Sign in/);
  await nav.locator('[data-tab="Alerts"]').click();
  assert.ok(await page.locator("#tcAlertsView").isVisible(), "Alerts should open its own full-page view");
  assert.match(await page.locator("#tcAlertsList").innerText(), /Sign in/);
  await nav.locator('[data-tab="Groups"]').click();
  assert.ok(await page.locator("#groups").isVisible(), "Groups should open the actual group workspace");
  assert.ok(await page.locator("#tcGroupName").isHidden(), "Guests must not see group creation controls");
  await nav.locator('[data-tab="Live"]').click();
  assert.ok(await page.locator('[data-community-view="Live"]').isVisible(), "Live Video should open its own view");
  assert.ok(await page.locator("#tcLiveTitle").isHidden(), "Guests must not see live room creation controls");
  await nav.locator('[data-tab="Chats"]').click();
  assert.ok(await page.locator("#chatList").isVisible(), "Chats should open the conversation list");
  await nav.locator('[data-tab="Home"]').click();
  assert.ok(await page.locator("#tcFeed").isVisible(), "Home should show the community feed");
  const tcNovaWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  assert.ok(tcNovaWidth.page <= tcNovaWidth.viewport, "TC NOVA navigation should not overflow a 390px mobile viewport");

  // Simulate the existing TAMILAN CAREERS account signing in; no separate Community account is created.
  await page.evaluate(() => {
    const session = { user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", user_metadata: { full_name: "TC NOVA Test Member" } } };
    for (const callback of window.__authCallbacks || []) callback("SIGNED_IN", session);
  });
  await page.waitForFunction(() => document.querySelector(".demo-pill")?.textContent === "SIGNED IN");
  assert.ok(await page.locator("#createAccountLink").isHidden(), "Signed-in members should not see Create account");
  assert.ok(await page.locator("#tcPostBody").isVisible(), "Signed-in members should see the post composer");
  assert.ok(await page.locator("#tcGuestPostNotice").isHidden(), "Signed-in members should not see guest prompts");
  await nav.locator('[data-tab="Profile"]').click();
  await page.waitForFunction(() => !document.querySelector("#tcOwnProfileFields")?.hidden);
  await nav.locator('[data-tab="Settings"]').click();
  await page.waitForFunction(() => !document.querySelector("#tcSettingsFields")?.hidden);
  assert.equal(tcNovaErrors.length, 0, "TC NOVA guest and signed-in navigation should run without uncaught JavaScript errors");

  for (const path of [
    "index.html", "government-jobs.html", "private-jobs.html", "international-jobs.html", "free-calling.html",
    "job-seeker-auth.html", "employer-auth.html", "company-job-portal.html",
    "apply-private-job.html", "apply-international-job.html", "mangai-control-center.html"
  ]) {
    const callingPageErrors = [];
    const captureCallingError = (error) => callingPageErrors.push(error.message);
    if (path === "free-calling.html") page.on("pageerror", captureCallingError);
    await load(path);
    const title = await page.title();
    assert.ok(title.length > 0, path + " should have a page title");
    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
    assert.match(viewport || "", /width=device-width/i, path + " should declare a mobile viewport");
    if (path === "free-calling.html") {
      const inlineScripts = await page.locator("script").allTextContents();
      assert.ok(inlineScripts.some((script) => script.includes("tc-call-turn-credentials")), "Calling page should request short-lived TURN credentials");
      assert.equal(await page.locator("#muteBtn").count(), 0, "Simplified calling page should not expose a microphone mute control");
      assert.equal(await page.locator("#callHistoryList").count(), 0, "Calling page should not expose call history in the simplified phone-like UI");
      assert.ok(inlineScripts.some((script) => script.includes("getUserMedia")), "Calling page should request microphone access for voice calls");
      assert.ok(await page.locator("#acceptBtn").count(), "Calling page should expose an Answer action for incoming calls");
      assert.ok(await page.locator("#rejectBtn").count(), "Calling page should expose a Reject action for incoming calls");
      assert.ok(await page.locator("#endBtn").count(), "Calling page should expose an End call action");
      assert.equal(callingPageErrors.length, 0, "Calling page should render without uncaught JavaScript errors");
      page.off("pageerror", captureCallingError);
    }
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
    if (await page.locator("#phone").count()) await page.locator("#phone").fill("+91 98765 43210");
    await page.locator("#registerPassword").fill("StrongPass123");
    await page.locator("#confirmPassword").fill("DifferentPass123");
    if (await page.locator("#callingCode").count()) await page.locator("#callingCode").fill("+91");
    if (await page.locator("#callingNumber").count()) await page.locator("#callingNumber").fill("9612345678");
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

  // Job Details focused preview checks: both audited sample posts, hierarchy, contrast and mobile overflow.
  await load("job-details-audit-demo.html");
  await page.locator(".hero h1").waitFor({ state: "visible" });
  assert.match(await page.locator(".hero h1").innerText(), /திருவாரூர் DCPU/);
  assert.match(await page.locator("body").innerText(), /ஒரு வழக்கிற்கு ₹10,000/);
  const overviewHeading = page.locator(".panel h2").first();
  const headingStyle = await overviewHeading.evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
    color: getComputedStyle(el).color
  }));
  assert.equal(headingStyle.background, "rgb(16, 35, 63)", "Job Details section heading should use dark navy");
  assert.equal(headingStyle.color, "rgb(255, 255, 255)", "Job Details section heading should use white text");
  await page.locator("#tnpsc").click();
  await page.locator(".hero h1").waitFor();
  assert.match(await page.locator(".hero h1").innerText(), /TNPSC/);
  assert.match(await page.locator("body").innerText(), /1,166/);
  assert.match(await page.locator("body").innerText(), /06 ஜனவரி 2027/);
  assert.match(await page.locator("body").innerText(), /Pay Matrix/);
  const mobileWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  assert.ok(mobileWidth.page <= mobileWidth.viewport, "Job Details preview should not overflow horizontally on a 390px mobile viewport");

  // Exercise the real Government Job Details template with an isolated Supabase mock.
  const governmentPageErrors = [];
  page.on("pageerror", (error) => governmentPageErrors.push(error.message));
  await load("government-job-details.html?id=11111111-1111-4111-8111-111111111111");
  await page.locator(".detail-premium.govt .detail-hero h2").waitFor({ state: "visible" });
  assert.match(await page.locator(".detail-hero h2").innerText(), /திருவாரூர் DCPU/);
  assert.match(await page.locator(".detail-premium").innerText(), /₹10,000 per case/);
  assert.match(await page.locator(".detail-premium").innerText(), /Apply Offline \/ Read Official Notice/);
  const offlineCta = page.locator(".detail-action-panel a.detail-cta").first();
  assert.equal(await offlineCta.getAttribute("href"), "https://tiruvarur.nic.in/notice/applications-are-invited-for-support-person-dcpu/", "offline CTA should lead to the official notice when no application URL exists");
  assert.equal(governmentPageErrors.length, 0, "Government Job Details template should render without uncaught JavaScript errors");
  await page.locator('.theme-mode-pill button[data-mode="dark"]').click();
  const darkSection = await page.locator(".detail-premium .premium-section, .detail-premium .detail-section").first().evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
    color: getComputedStyle(el).color
  }));
  assert.equal(darkSection.background, "rgb(24, 35, 55)", "real Government Job Details sections should use the dark surface");
  assert.equal(darkSection.color, "rgb(231, 237, 247)", "real Government Job Details text should remain readable in dark mode");
  const realTemplateMobileWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  assert.ok(realTemplateMobileWidth.page <= realTemplateMobileWidth.viewport, "real Government Job Details template should not overflow on mobile");

  // Exercise the real Indian Private Job Details template with isolated mock data.
  const privatePageErrors = [];
  page.on("pageerror", (error) => privatePageErrors.push(error.message));
  await load("private-job-details.html?id=22222222-2222-4222-8222-222222222222");
  await page.locator(".detail-premium.private .detail-hero h2").waitFor({ state: "visible" });
  assert.match(await page.locator(".detail-hero h2").innerText(), /Software Engineer/);
  assert.match(await page.locator(".detail-premium").innerText(), /Example Technologies/);
  assert.match(await page.locator(".detail-premium").innerText(), /INR 30000/);
  assert.equal(await page.locator(".detail-action-panel a.detail-cta").first().getAttribute("href"), "https://careers.example.com/jobs/software-engineer");
  assert.equal(privatePageErrors.length, 0, "Private Job Details template should render without uncaught JavaScript errors");
  await page.locator('.theme-mode-pill button[data-mode="dark"]').click();
  const privateDark = await page.locator(".detail-premium .premium-section, .detail-premium .detail-section").first().evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
    color: getComputedStyle(el).color
  }));
  assert.equal(privateDark.background, "rgb(24, 35, 55)", "Private Job Details should use the dark surface");
  assert.equal(privateDark.color, "rgb(231, 237, 247)", "Private Job Details text should remain readable in dark mode");
  const privateMobile = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  assert.ok(privateMobile.page <= privateMobile.viewport, "Private Job Details should not overflow on mobile");

  // Exercise the real International Job Details template with isolated mock data.
  const internationalPageErrors = [];
  page.on("pageerror", (error) => internationalPageErrors.push(error.message));
  await load("international-job-details.html?id=33333333-3333-4333-8333-333333333333");
  await page.locator(".detail-premium.global .detail-hero h2").waitFor({ state: "visible" });
  assert.match(await page.locator(".detail-hero h2").innerText(), /Registered Nurse/);
  assert.match(await page.locator(".detail-premium").innerText(), /United Arab Emirates/);
  assert.match(await page.locator(".detail-premium").innerText(), /AED/);
  assert.equal(await page.locator(".detail-action-panel a.detail-cta").first().getAttribute("href"), "https://careers.example.org/jobs/registered-nurse");
  assert.equal(internationalPageErrors.length, 0, "International Job Details template should render without uncaught JavaScript errors");
  await page.locator('.theme-mode-pill button[data-mode="dark"]').click();
  const internationalDark = await page.locator(".detail-premium .premium-section, .detail-premium .detail-section").first().evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
    color: getComputedStyle(el).color
  }));
  assert.equal(internationalDark.background, "rgb(24, 35, 55)", "International Job Details should use the dark surface");
  assert.equal(internationalDark.color, "rgb(231, 237, 247)", "International Job Details text should remain readable in dark mode");
  const internationalMobile = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  assert.ok(internationalMobile.page <= internationalMobile.viewport, "International Job Details should not overflow on mobile");

  // Static render smoke for every Super Admin HTML page. JavaScript is disabled here
  // so authentication redirects do not mask whether the page has real markup/content.
  const adminContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    javaScriptEnabled: false
  });
  const adminPage = await adminContext.newPage();
  for (const path of adminPages) {
    const response = await adminPage.goto("http://127.0.0.1:4173/" + path, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200, path + " should return HTTP 200");
    assert.ok((await adminPage.title()).trim().length > 0, path + " should have a title");
    const viewport = await adminPage.locator('meta[name="viewport"]').getAttribute("content");
    assert.match(viewport || "", /width=device-width/i, path + " should declare a mobile viewport");
    const bodyText = (await adminPage.locator("body").innerText()).trim();
    const bodyMarkupText = (await adminPage.locator("body").textContent()).trim();
    // Some protected pages intentionally hide their body until authenticated JavaScript completes.
    assert.ok(bodyText.length >= 20 || bodyMarkupText.length >= 20, path + " should contain non-empty page content (including auth-gated markup)");
    assert.ok(await adminPage.locator("body > *").count() > 0, path + " should contain visible page structure");
  }
  await adminContext.close();

  await load("tests/browser/admin-language-fixture.html");
  await page.locator(".tc-admin-language").waitFor({ state: "visible" });
  assert.equal(await page.locator(".language-toggle, [data-lang-choice], [data-ui-lang]").count(), 0, "legacy language controls should be removed in favor of one shared switch");
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "admin language should default to English");
  assert.equal(await page.locator("h1").innerText(), "Activity Logs", "English interface should remain readable");
  await page.locator('.tc-admin-language button[data-lang="ta"]').click();
  assert.equal(await page.locator("html").getAttribute("lang"), "ta", "Tamil language switch should update the document language");
  assert.equal(await page.locator("h1").innerText(), "செயல்பாட்டு பதிவுகள்", "Tamil switch should translate English labels");
  await page.locator('.tc-admin-language button[data-lang="en"]').click();
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "English switch should restore English labels");
  assert.equal(await page.locator("h1").innerText(), "Activity Logs", "English switch should restore the original English labels");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".tc-admin-language").waitFor({ state: "visible" });
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "English preference should persist across page reloads");

  // Direct navigation to operational Super Admin pages must fail closed for guests.
  for (const path of ["super-admin.html", "super-admin-government-jobs.html", "super-admin-security.html"]) {
    await load(path);
    await page.waitForURL("**/super-admin-login.html");
    assert.match(await page.title(), /Super Admin Sign In/i, path + " must redirect unauthenticated visitors to the Super Admin login");
  }

  await context.close();
  console.log("Browser smoke checks passed: public page loads, all Super Admin pages have non-empty mobile-ready static markup, student/employer auth tabs, password mismatch validation, password visibility, protected account/application guards, market labels, and Tamil / English admin language switching with persistent preference.");
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
