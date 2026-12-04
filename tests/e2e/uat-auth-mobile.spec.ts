import { expect, test, type Page } from "playwright/test";

/**
 * UAT A1/A2/A5/A7/K4: peran, pengalihan, logout, anti-loop, dan lebar HP.
 * Data tidak dibuat; akun seed dipakai apa adanya.
 */
const PASSWORD = "Klinik123!";

async function login(page: Page, email: string, expected: RegExp) {
  await page.goto("/masuk");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(expected, { timeout: 60_000 });
}

test("A1/A7: paramedis masuk /admin dan /masuk tidak memantul", async ({ page }) => {
  await login(page, "paramedis@klinik.test", /\/admin(\/|$)/);
  await expect(page.getByRole("heading", { name: "Ringkasan hari ini" })).toBeVisible();

  await page.goto("/masuk");
  await page.waitForURL(/\/admin(\/|$)/);
  await page.goto("/masuk?next=/admin/antrean");
  await page.waitForURL(/\/admin\/antrean$/);
});

test("A2/A5: klien dipulangkan dari /admin dan logout menghapus sesi", async ({ page }) => {
  await login(page, "klien@klinik.test", /\/portal(\/|$)/);

  await page.goto("/admin");
  await page.waitForURL(/\/portal(\/|$)/, { timeout: 30_000 });

  await page.goto("/portal");
  await page.getByRole("button", { name: "Keluar" }).click();
  await page.waitForURL(/\/masuk(\?|$)/, { timeout: 30_000 });

  await page.goto("/portal");
  await page.waitForURL(/\/masuk\?next=%2Fportal|\/masuk\?next=\/portal|\/masuk$/, { timeout: 30_000 });
});

test("A2: staf yang membuka /portal diarahkan ke /admin", async ({ page }) => {
  await login(page, "admin@klinik.test", /\/admin(\/|$)/);
  await page.goto("/portal");
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 30_000 });
});

test("K4: halaman utama tidak scroll samping di 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const problems: string[] = [];
  async function check(path: string) {
    await page.goto(path, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) problems.push(`${path}: +${overflow}px`);
  }

  await check("/");
  await check("/booking");
  await check("/masuk");

  await login(page, "klien@klinik.test", /\/portal(\/|$)/);
  await check("/portal");

  await page.getByRole("button", { name: "Keluar" }).click();
  await page.waitForURL(/\/masuk(\?|$)/, { timeout: 30_000 });
  await login(page, "admin@klinik.test", /\/admin(\/|$)/);
  await check("/admin");
  await check("/admin/antrean");
  await check("/admin/kasir");

  expect(problems).toEqual([]);
});
