import { expect, test, type Browser, type Page } from "playwright/test";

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

test("laporan pendapatan hanya untuk admin", async ({ browser }) => {
  const owner = await login(browser, "admin@klinik.test");
  await owner.goto("/admin/laporan");
  await expect(owner.getByRole("heading", { name: "Laporan pendapatan", level: 2 })).toBeVisible();
  await expect(owner.getByText(/^Pendapatan · /)).toBeVisible();
  await expect(owner.getByText("Filter aktif")).toHaveCount(0);
  await expect(owner.getByRole("link", { name: "Ekspor CSV" })).toHaveAttribute("download", /laporan-pendapatan-.*\.csv/);
  const pdfLink = owner.getByRole("link", { name: "Unduh PDF" });
  await expect(pdfLink).toHaveAttribute("href", /\/api\/admin\/laporan\/pendapatan\.pdf/);
  const pdfResponse = await owner.request.get(await pdfLink.getAttribute("href") ?? "");
  expect(pdfResponse.status()).toBe(200);
  expect(pdfResponse.headers()["content-type"]).toContain("application/pdf");
  expect(pdfResponse.headers()["content-disposition"]).toContain("laporan-pendapatan-");

  const csvLink = owner.getByRole("link", { name: "Ekspor CSV" });
  const csvResponse = await owner.request.get(await csvLink.getAttribute("href") ?? "");
  expect(csvResponse.status()).toBe(200);
  expect(csvResponse.headers()["content-type"]).toContain("text/csv");
  expect(csvResponse.headers()["content-disposition"]).toContain("laporan-pendapatan-");

  await owner.goto("/admin/laporan?mode=month&month=2026-11");
  await expect(owner.getByText("Tren pendapatan harian")).toBeVisible();
  const monthChart = owner.getByRole("img", { name: "Grafik pendapatan harian November 2026" });
  await expect(monthChart).toBeVisible();
  await expect(monthChart).toHaveAttribute("data-chart-points", "30");
  await expect(owner.locator(".recharts-area-curve")).not.toHaveCount(0);
  await expect(owner.getByText("Pendapatan per layanan")).toBeVisible();
  await expect(owner.getByText("Pemakaian obat")).toBeVisible();
  await expect(owner.getByText("Pendapatan per dokter")).toHaveCount(0);

  await owner.goto("/admin/laporan?mode=year&year=2026");
  await expect(owner.getByText("Tren pendapatan bulanan")).toBeVisible();
  await expect(owner.getByRole("img", { name: "Grafik pendapatan bulanan Tahun 2026" })).toHaveAttribute("data-chart-points", "12");

  await owner.goto("/admin/laporan?mode=month&month=2026-11&q=tidak-ada-invoice");
  await expect(owner.getByText("Filter aktif")).toBeVisible();
  await expect(owner.getByText("Cari: tidak-ada-invoice")).toBeVisible();
  await expect(owner.getByText("Tidak ada pembayaran yang cocok dengan filter.")).toBeVisible();

  await owner.goto("/admin/laporan");
  await owner.getByRole("button", { name: "Filter", exact: true }).click();
  await owner.getByRole("button", { name: "Tahunan", exact: true }).click();
  await expect(owner).toHaveURL(/mode=year/);
  await expect(owner.getByText("Tren pendapatan bulanan")).toBeVisible();
  await owner
    .getByRole("textbox", { name: "Cari invoice, layanan, obat, atau dokter" })
    .fill("tidak-ada-invoice");
  await expect(owner).toHaveURL(/q=tidak-ada-invoice/, { timeout: 20_000 });
  await expect(owner.getByText("Filter aktif")).toBeVisible();
  await expect(owner.getByText("Cari: tidak-ada-invoice")).toBeVisible();
  await owner.context().close();

  const receptionist = await login(browser, "resepsi@klinik.test");
  await receptionist.goto("/admin/laporan");
  await expect(receptionist.getByText("Akses terbatas")).toBeVisible();
  await expect(receptionist.getByText("Laporan pendapatan hanya dapat dibuka oleh owner dan admin.")).toBeVisible();
  await receptionist.context().close();
});
