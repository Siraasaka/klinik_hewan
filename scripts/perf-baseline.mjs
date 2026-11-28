// Baseline performa: Playwright (vital + bundle) + Lighthouse (TBT/LCP/CLS)
// pakai sesi login yang sama. Hasil mentah: docs/PERFORMA-BASELINE.json
// shortcut: INP lab tidak bermakna tanpa interaksi nyata, jadi TBT Lighthouse
// dilaporkan sebagai proksi INP; upgrade bila ada data CrUX/field.
import { chromium } from "playwright";
import lighthouse from "lighthouse";
import { launch as launchChrome } from "chrome-launcher";
import { writeFileSync } from "node:fs";

const BASE = process.env.PERF_BASE_URL ?? "http://localhost:3000";
const OUT = "docs/PERFORMA-BASELINE.json";
const CHROME_PATH =
  process.env.CHROME_PATH ??
  "C:\\Users\\Ikhwan\\AppData\\Local\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe";

const PAGES = [
  { path: "/admin", role: "staff" },
  { path: "/admin/antrean", role: "staff" },
  { path: "/admin/laporan", role: "staff" },
  { path: "/admin/kasir", role: "staff" },
  { path: "/portal", role: "client" },
];
const VIEWPORTS = {
  mobile: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 3 },
  desktop: { width: 1440, height: 900, isMobile: false, deviceScaleFactor: 1 },
};

async function loginState(browser, email) {
  const ctx = await browser.newContext({ baseURL: BASE });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/masuk`, { waitUntil: "domcontentloaded" });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("Klinik123!");
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/masuk"), { timeout: 30_000 }),
    page.locator("button[type=submit]").first().click(),
  ]);
  const cookies = await ctx.cookies();
  await ctx.close();
  return cookies;
}

const cookieHeader = (cookies) =>
  cookies.map((c) => `${c.name}=${c.value}`).join("; ");

async function playwrightMetrics(page, url) {
  await page.goto(url, { waitUntil: "load", timeout: 60_000 });
  // beri waktu hydration + request data selesai
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
  return page.evaluate(async () => {
    const nav = performance.getEntriesByType("navigation")[0];
    const paints = performance.getEntriesByType("paint");
    const buffered = (type) =>
      new Promise((res) => {
        let value = 0;
        const po = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) value = e.value ?? e.startTime;
        });
        po.observe({ type, buffered: true });
        setTimeout(() => {
          po.disconnect();
          res(value);
        }, 150);
      });
    const lcp = await new Promise((res) => {
      let value = 0;
      const po = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        value = entries[entries.length - 1].startTime;
      });
      po.observe({ type: "largest-contentful-paint", buffered: true });
      setTimeout(() => {
        po.disconnect();
        res(value);
      }, 150);
    });
    const cls = await buffered("layout-shift");
    const resources = performance.getEntriesByType("resource");
    const sameOrigin = (r) => r.name.startsWith(location.origin);
    const js = resources.filter(
      (r) => sameOrigin(r) && (r.initiatorType === "script" || r.name.endsWith(".js")),
    );
    const css = resources.filter((r) => sameOrigin(r) && r.name.endsWith(".css"));
    const sum = (arr, key) => arr.reduce((a, r) => a + (r[key] || 0), 0);
    return {
      ttfb: Math.round(nav.responseStart - nav.requestStart),
      domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
      loadEvent: Math.round(nav.loadEventEnd),
      fcp: Math.round(paints.find((p) => p.name === "first-contentful-paint")?.startTime ?? 0),
      lcp: Math.round(lcp),
      cls: Number(cls.toFixed(4)),
      requests: resources.length,
      transferTotalKB: Math.round(sum(resources.filter(sameOrigin), "transferSize") / 1024),
      jsFiles: js.length,
      jsTransferKB: Math.round(sum(js, "transferSize") / 1024),
      jsDecodedKB: Math.round(sum(js, "decodedBodySize") / 1024),
      cssTransferKB: Math.round(sum(css, "transferSize") / 1024),
    };
  });
}

async function runLighthouse(url, cookie, viewport) {
  const chrome = await launchChrome({
    chromePath: CHROME_PATH,
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"],
  });
  try {
    const isMobile = viewport.isMobile;
    const config = {
      extends: "lighthouse:default",
      settings: {
        onlyCategories: ["performance"],
        formFactor: isMobile ? "mobile" : "desktop",
        screenEmulation: {
          width: viewport.width,
          height: viewport.height,
          deviceScaleFactor: isMobile ? 3 : 1,
          mobile: isMobile,
          disabled: false,
        },
        maxWaitForLoad: 45_000,
      },
    };
    const result = await lighthouse(
      url,
      { port: chrome.port, output: "json", logLevel: "error", extraHeaders: { Cookie: cookie } },
      config,
    );
    const a = result.lhr.audits;
    const n = (id) => a[id]?.numericValue ?? null;
    return {
      score: result.lhr.categories.performance.score,
      lcpMs: Math.round(n("largest-contentful-paint") ?? 0),
      tbtMs: Math.round(n("total-blocking-time") ?? 0),
      cls: Number((n("cumulative-layout-shift") ?? 0).toFixed(4)),
      ttfbMs: Math.round(n("server-response-time") ?? 0),
      fcpMs: Math.round(n("first-contentful-paint") ?? 0),
      speedIndexMs: Math.round(n("speed-index") ?? 0),
      byteWeightKB: Math.round((n("total-byte-weight") ?? 0) / 1024),
      networkRequests: a["network-requests"]?.details?.items?.length ?? null,
      finalUrl: result.lhr.finalDisplayedUrl,
    };
  } finally {
    await chrome.kill();
  }
}

const browser = await chromium.launch();
const results = [];
for (const [role, email] of [
  ["staff", "admin@klinik.test"],
  ["client", "klien@klinik.test"],
]) {
  const cookies = await loginState(browser, email);
  for (const p of PAGES.filter((x) => x.role === role)) {
    for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
      const ctx = await browser.newContext({
        baseURL: BASE,
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.deviceScaleFactor,
        isMobile: vp.isMobile,
        storageState: { cookies },
      });
      const page = await ctx.newPage();
      const url = `${BASE}${p.path}`;
      console.log(`playwright ${p.path} @${vpName}`);
      let pw = null;
      try {
        pw = await playwrightMetrics(page, url);
      } catch (e) {
        pw = { error: String(e) };
      }
      await ctx.close();
      console.log(`lighthouse ${p.path} @${vpName}`);
      let lh = null;
      try {
        lh = await runLighthouse(url, cookieHeader(cookies), vp);
      } catch (e) {
        lh = { error: String(e) };
      }
      results.push({ path: p.path, role, viewport: vpName, playwright: pw, lighthouse: lh });
    }
  }
}
await browser.close();
writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), base: BASE, results }, null, 2));
console.log(`selesai → ${OUT}`);
