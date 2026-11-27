import { expect, test } from "playwright/test";

/**
 * CRUD pasien lewat UI: tambah pemilik, tambah hewan, ubah pemilik, lalu
 * arsipkan pemilik. Arsip pemilik harus ikut menyembunyikan hewannya.
 */
const RUN_ID = String(Date.now()).slice(-8);
const OWNER = `E2E CRUD Owner ${RUN_ID}`;
const OWNER_EDIT = `E2E CRUD Owner Edit ${RUN_ID}`;
const PHONE = `62813${RUN_ID}`;
const PET = `E2E CRUD Pet ${RUN_ID}`;

test("pasien CRUD: pemilik + hewan lalu arsip pemilik", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());

  await page.goto("/masuk");
  await page.locator("#email").fill("admin@klinik.test");
  await page.locator("#password").fill("Klinik123!");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 60_000 });

  await page.goto("/admin/pasien/pemilik");
  await page.getByRole("button", { name: "Tambah pemilik" }).click();
  const ownerDialog = page.getByRole("dialog");
  await expect(ownerDialog).toBeVisible();
  await ownerDialog.locator("#full_name").fill(OWNER);
  await ownerDialog.locator("#phone").fill(PHONE);
  await ownerDialog.getByRole("button", { name: "Simpan pemilik" }).click();
  await expect(ownerDialog).toBeHidden({ timeout: 30_000 });

  const ownerRow = page.locator("li").filter({ hasText: OWNER }).first();
  await expect(ownerRow).toBeVisible({ timeout: 30_000 });
  await ownerRow.getByRole("link").first().click();
  await page.waitForURL(/\/admin\/pasien\/pemilik\/[0-9a-f-]+$/);

  await page.locator("summary", { hasText: "Tambah hewan" }).click();
  await page.locator("#name").fill(PET);
  await page.getByRole("button", { name: "Simpan hewan" }).click();
  await expect(page.getByText(PET, { exact: true }).first()).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: "Ubah pemilik" }).click();
  const editDialog = page.getByRole("dialog");
  await editDialog.locator("#full_name").fill(OWNER_EDIT);
  await editDialog.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(editDialog).toBeHidden({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: OWNER_EDIT })).toBeVisible({ timeout: 30_000 });

  await page.goto("/admin/pasien/pemilik");
  const editedRow = page.locator("li").filter({ hasText: OWNER_EDIT }).first();
  await expect(editedRow).toBeVisible({ timeout: 30_000 });
  await editedRow.getByRole("button", { name: "Arsipkan" }).click();
  await expect(page.locator("li").filter({ hasText: OWNER_EDIT })).toHaveCount(0, {
    timeout: 30_000,
  });

  await page.goto("/admin/pasien/hewan");
  await expect(page.getByText(PET, { exact: true })).toHaveCount(0);
});
