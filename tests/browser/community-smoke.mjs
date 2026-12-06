import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript" };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const relative = pathname === "/" ? "messages.html" : pathname.replace(/^\/+/, "");
    const file = resolve(root, relative);
    if (file !== root && !file.startsWith(root + sep)) throw new Error("Path traversal blocked");
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});

const supabaseStub = `
window.supabase = {
  createClient: () => {
    const query = new Proxy({}, {
      get: (_target, key) => {
        if (key === "then") return (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject);
        if (key === "single" || key === "maybeSingle") return async () => ({ data: null, error: null });
        return () => query;
      }
    });
    return {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
      },
      from: () => query,
      functions: { invoke: async () => ({ data: null, error: null }) }
    };
  }
};
`;

let browser;
const serverErrors = [];
try {
  await new Promise((resolve) => server.listen(4174, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    window.__communityAlerts = [];
    window.alert = (message) => window.__communityAlerts.push(String(message));
    window.prompt = () => null;
  });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("http://127.0.0.1:4174/")) return route.continue();
    if (url.includes("@supabase/supabase-js")) {
      return route.fulfill({ status: 200, contentType: "application/javascript", body: supabaseStub });
    }
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => serverErrors.push(error.message));

  const load = async (path) => {
    const response = await page.goto("http://127.0.0.1:4174/" + path, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200, path + " should return HTTP 200");
    await page.locator("body").waitFor();
  };

  await load("messages.html");
  assert.ok((await page.title()).toLowerCase().includes("community"), "Community feed page should identify itself");
  for (const id of ["tcPostBody", "tcPostPhoto", "tcPublishPost", "tcGroupName", "tcCreateGroup", "tcLiveTitle", "tcCreateLive", "tcFeed", "tcGroups", "tcLiveRooms"]) {
    assert.equal(await page.locator("#" + id).count(), 1, "Community guest page should include #" + id);
  }
  assert.ok((await page.locator("#tcPostPhoto").getAttribute("accept") || "").includes("image/jpeg"), "Photo picker should accept images");
  assert.ok(!(await page.locator("#tcPostPhoto").getAttribute("accept") || "").includes("video"), "Photo picker must not advertise video uploads");
  await page.getByText(/Sign in to view and publish community posts/i).waitFor();
  await page.getByText(/Sign in to view and create groups/i).waitFor();

  for (const [id, label] of [
    ["tcPublishPost", "Post"],
    ["tcCreateGroup", "Create group"],
    ["tcCreateLive", "Schedule live"]
  ]) {
    await page.locator("#" + id).click();
    await page.locator("#toast").waitFor({ state: "visible" });
    assert.match(await page.locator("#toast").innerText(), /Login|Sign in/i, label + " action must require login for a guest");
  }

  const feedWidth = await page.evaluate(() => ({ body: document.body.scrollWidth, viewport: document.documentElement.clientWidth }));
  assert.ok(feedWidth.body <= feedWidth.viewport + 2, "Community page should not overflow horizontally on a 390px mobile viewport");

  await load("community-moderation.html");
  await page.getByText(/Sign in required/i).waitFor();
  await page.getByText(/Please sign in through Super Admin login/i).waitFor();

  await load("community-appeal.html");
  await page.getByText(/Please sign in to your TAMILAN CAREERS account/i).waitFor();

  await load("community-legal.html");
  for (const id of ["terms", "privacy", "rules", "grievance", "retention", "adsense"]) {
    assert.equal(await page.locator("#" + id).count(), 1, "Community policy section #" + id + " should exist");
  }
  assert.ok((await page.locator("body").innerText()).includes("Pre-launch legal review required"), "Policy page should clearly disclose its draft/pre-launch status");

  assert.deepEqual(serverErrors, [], "Community guest pages should not throw uncaught JavaScript errors");
  await context.close();
  console.log("Community guest browser smoke passed: feed, image-only picker, guest action login gates, mobile overflow, Super Admin login guard, member appeal login guard, and policy sections.");
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
