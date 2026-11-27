import { expect, test } from "playwright/test";

async function login(page: import("playwright/test").Page, email: string) {
  await page.goto("/masuk");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("Klinik123!");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 60_000 });
}

test("audit log dapat dibuka admin", async ({ page }) => {
  await login(page, "admin@klinik.test");
  await page.goto("/admin/audit-log");

  await expect(page.getByRole("heading", { name: "Audit log", level: 1 })).toBeVisible();
  const empty = page.getByText("Belum ada aktivitas tercatat");
  const table = page.locator("table");
  await expect(empty.or(table).first()).toBeVisible();
});

test("audit log menolak peran non-manajemen", async ({ page }) => {
  await login(page, "resepsi@klinik.test");
  await page.goto("/admin/audit-log");

  await expect(page.getByText("Akses terbatas")).toBeVisible();
  await expect(page.getByText("Audit log hanya dapat dibuka oleh owner dan admin.")).toBeVisible();
});
