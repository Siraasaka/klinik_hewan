import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "playwright/test";

/** Aksesibilitas WCAG 2 A/AA (axe) untuk halaman publik, admin, dan portal. */
// Animasi masuk (opacity) membuat axe membaca warna setengah transparan.
test.use({ reducedMotion: "reduce" });

const PUBLIC = ["/", "/booking", "/masuk"];
const ADMIN = [
  "/admin", "/admin/jadwal", "/admin/antrean", "/admin/pasien/klien", "/admin/pasien/hewan",
  "/admin/pemeriksaan", "/admin/medis", "/admin/farmasi", "/admin/vaksinasi", "/admin/rawat-inap",
  "/admin/grooming", "/admin/kasir", "/admin/laporan", "/admin/pengingat", "/admin/pegawai",
  "/admin/pengaturan", "/admin/audit-log",
];
const PORTAL = ["/portal", "/portal/booking", "/portal/riwayat", "/portal/tagihan", "/portal/akun"];

async function login(page: Page, email: string) {
  await page.goto("/masuk");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("Klinik123!");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/(admin|portal)/, { timeout: 60_000 });
}

async function scan(page: Page, paths: string[]) {
  const problems: string[] = [];
  for (const path of paths) {
    await page.goto(path, { waitUntil: "networkidle" });
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    for (const v of result.violations) problems.push(`${path}: ${v.id} (${v.nodes.length})`);
  }
  expect(problems).toEqual([]);
}

test("a11y publik", async ({ page }) => scan(page, PUBLIC));
test("a11y admin", async ({ page }) => {
  await login(page, "admin@klinik.test");
  await scan(page, ADMIN);
});
test("a11y portal klien", async ({ page }) => {
  await login(page, "klien@klinik.test");
  await scan(page, PORTAL);
});
