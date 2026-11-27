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
  await expect(vet.getByRole("heading", { name: "Farmasi", level: 1 })).toBeVisible();
  await expect(vet.getByText("Stok per obat")).toBeVisible();
  await expect(vet.getByRole("button", { name: "Terima stok" })).toBeVisible();
  await expect(vet.getByRole("button", { name: "Penyesuaian" })).toBeVisible();
  await expect(vet.getByRole("button", { name: "Batas minimum" })).toBeVisible();
  await expect(vet.getByText("Batch bersisa", { exact: true })).toBeVisible();
  await expect(vet.getByText("Pergerakan terbaru")).toBeVisible();

  // Stok hasil hitung ledger tampil, bukan angka yang bisa diedit.
  await expect(vet.getByRole("cell", { name: "Amoxicillin" }).first()).toBeVisible();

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

  await vet.getByRole("button", { name: "Terima stok" }).click();
  const receiveSheet = vet.getByRole("dialog");
  await expect(receiveSheet.getByRole("heading", { name: "Terima stok", level: 2 })).toBeVisible();

  const cetirizineValue = await receiveSheet
    .locator("#receive-drug option", { hasText: "Cetirizine" })
    .getAttribute("value");
  if (!cetirizineValue) throw new Error("Obat Cetirizine tidak ada di pilihan.");

  await receiveSheet.locator("#receive-drug").selectOption(cetirizineValue);
  await receiveSheet.locator("#receive-batch").fill(batchNumber);
  await receiveSheet.locator("#receive-expiry").fill("2030-12-31");
  await receiveSheet.locator("#receive-quantity").fill("1");
  await receiveSheet.locator("#receive-cost").fill("0");
  await receiveSheet.locator("#receive-supplier").fill("Uji E2E");
  await receiveSheet.getByRole("button", { name: "Terima stok" }).click();
  await expect(vet.getByText("Stok diterima: 1 unit masuk ke batch baru.")).toBeVisible({
    timeout: 30_000,
  });
  await vet.keyboard.press("Escape");
  await expect(receiveSheet).toBeHidden();

  await vet.getByRole("button", { name: "Penyesuaian" }).click();
  const adjustSheet = vet.getByRole("dialog");
  await expect(adjustSheet.getByRole("heading", { name: "Penyesuaian stok", level: 2 })).toBeVisible();

  const batchValue = await adjustSheet
    .locator("#adjust-batch option", { hasText: batchNumber })
    .getAttribute("value");
  if (!batchValue) throw new Error("Batch hasil penerimaan tidak muncul di pilihan.");

  await adjustSheet.locator("#adjust-batch").selectOption(batchValue);
  await adjustSheet.locator("#adjust-direction").selectOption("-1");
  await adjustSheet.locator("#adjust-quantity").fill("1");
  await adjustSheet.locator("#adjust-reason").fill("Uji E2E: koreksi keluar");
  await adjustSheet.getByRole("button", { name: "Catat penyesuaian" }).click();
  await expect(vet.getByText("Penyesuaian dicatat. Sisa batch kini 0 unit.")).toBeVisible({
    timeout: 30_000,
  });
  await vet.keyboard.press("Escape");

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
