import { expect, test, type Browser, type Page } from "playwright/test";

/**
 * Smoke test halaman Farmasi (M2.1).
 *
 * Jalur tulis memakai batch uji satu unit lalu kompensasi satu unit; net stok
 * tetap sama, sedangkan jejak append-only dan audit tetap bisa diverifikasi.
 */

const PASSWORD = "Klinik123!";

async function login(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/masuk");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 60_000 });
  return page;
}

test("farmasi tampil untuk dokter dan tertutup untuk resepsionis", async ({ browser }) => {
  const vet = await login(browser, "dokter@klinik.test");

  await vet.goto("/admin/farmasi");
  await expect(vet.getByRole("heading", { name: "Farmasi", level: 2 })).toBeVisible();
  await expect(vet.getByText("Stok per obat")).toBeVisible();
  await expect(vet.getByText("Terima stok", { exact: true }).first()).toBeVisible();
  await expect(vet.getByText("Penyesuaian stok", { exact: true }).first()).toBeVisible();
  await expect(vet.getByText("Batch bersisa", { exact: true })).toBeVisible();
  await expect(vet.getByText("Pergerakan terbaru")).toBeVisible();

  // Stok hasil hitung ledger tampil, bukan angka yang bisa diedit.
  await expect(vet.getByRole("cell", { name: "Amoxicillin" }).first()).toBeVisible();
  await expect(vet.getByRole("button", { name: "Terima stok" })).toBeVisible();
  await expect(vet.getByRole("button", { name: "Catat penyesuaian" })).toBeVisible();

  // Menu Farmasi sudah aktif (bukan "segera").
  const farmasiLink = vet.getByRole("link", { name: "Farmasi" });
  await expect(farmasiLink).toHaveAttribute("href", "/admin/farmasi");

  // ── Jalur tulis: terima 1 unit lalu keluarkan 1 unit (net nol) ───────────
  // Ledger append-only, jadi jejak dua pergerakan ini memang tersimpan.
  const stockTableBefore = vet.locator("table").first();
  const cetirizineRowBefore = stockTableBefore.getByRole("row", { name: /Cetirizine/ });
  const stockBefore = await cetirizineRowBefore.getByRole("cell").nth(1).textContent();
  if (!stockBefore) throw new Error("Stok Cetirizine tidak terbaca.");
  const batchNumber = `E2E-${Date.now()}`;
  const cetirizineValue = await vet
    .locator("#receive-drug option", { hasText: "Cetirizine" })
    .getAttribute("value");
  if (!cetirizineValue) throw new Error("Obat Cetirizine tidak ada di pilihan.");

  await vet.locator("#receive-drug").selectOption(cetirizineValue);
  await vet.locator("#receive-batch").fill(batchNumber);
  await vet.locator("#receive-expiry").fill("2030-12-31");
  await vet.locator("#receive-quantity").fill("1");
  await vet.locator("#receive-cost").fill("0");
  await vet.locator("#receive-supplier").fill("Uji E2E");
  await vet.getByRole("button", { name: "Terima stok" }).click();
  await expect(vet.getByText("Stok diterima: 1 unit masuk ke batch baru.")).toBeVisible({
    timeout: 30_000,
  });

  const batchValue = await vet
    .locator("#adjust-batch option", { hasText: batchNumber })
    .getAttribute("value");
  if (!batchValue) throw new Error("Batch hasil penerimaan tidak muncul di pilihan.");

  await vet.locator("#adjust-batch").selectOption(batchValue);
  await vet.locator("#adjust-direction").selectOption("-1");
  await vet.locator("#adjust-quantity").fill("1");
  await vet.locator("#adjust-reason").fill("Uji E2E: koreksi keluar");
  await vet.getByRole("button", { name: "Catat penyesuaian" }).click();
  await expect(vet.getByText("Penyesuaian dicatat. Sisa batch kini 0 unit.")).toBeVisible({
    timeout: 30_000,
  });

  // Net stok Cetirizine tidak berubah (masuk 1, keluar 1).
  const stockTable = vet.locator("table").first();
  const cetirizineRow = stockTable.getByRole("row", { name: /Cetirizine/ });
  const cetirizineStockCell = cetirizineRow.getByRole("cell").nth(1);
  await expect(cetirizineStockCell).toHaveText(stockBefore);

  await vet.context().close();

  const receptionist = await login(browser, "resepsi@klinik.test");
  await receptionist.goto("/admin/farmasi");
  await expect(receptionist.getByText("Akses terbatas")).toBeVisible();
  await expect(receptionist.getByText("Farmasi hanya dapat dibuka oleh dokter")).toBeVisible();
  await receptionist.context().close();
});
