import { expect, test } from "playwright/test";

const PASSWORD = "Klinik123!";

test("tanggal lampau tidak membuka booking", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/masuk");
  await page.locator("#email").fill("admin@klinik.test");
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 60_000 });

  const today = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date());
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(today);
  await expect(page.getByRole("button", { name: "Hari ini" })).toBeVisible();

  await page.getByRole("button", { name: "Minggu lalu" }).click();
  await page.getByRole("button", { name: "Tambah booking" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tidak bisa menambah booking" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(heading).toHaveText(today);

  await page.getByRole("button", { name: "Hari ini" }).click();
  await expect(page.getByRole("button", { name: "Tambah booking" })).toBeVisible();
});
