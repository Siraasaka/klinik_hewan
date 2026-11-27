import { expect, test } from "playwright/test";

test("vaksinasi dan kartu vaksin dapat dibuka staf", async ({ page }) => {
  await page.goto("/masuk");
  await page.locator("#email").fill("dokter@klinik.test");
  await page.locator("#password").fill("Klinik123!");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 60_000 });

  await page.goto("/admin/vaksinasi");
  await expect(page.getByRole("main").getByRole("heading", { name: "Vaksinasi", level: 1 })).toBeVisible();
  await expect(page.getByText("Jatuh tempo", { exact: true })).toBeVisible();
  await expect(page.getByText("Riwayat terbaru", { exact: true })).toBeVisible();

  const cardLink = page.locator('a[href^="/admin/vaksinasi/"][href$="/kartu"]').first();
  if (await cardLink.count()) {
    // Kartu dibuka di tab baru agar bisa langsung dicetak.
    const [card] = await Promise.all([
      page.context().waitForEvent("page"),
      cardLink.click(),
    ]);
    await expect(card.getByRole("heading", { name: "Kartu Vaksinasi", level: 1 })).toBeVisible();
    await expect(card.getByText("Riwayat vaksinasi", { exact: true })).toBeVisible();
    await card.close();
  }
});
