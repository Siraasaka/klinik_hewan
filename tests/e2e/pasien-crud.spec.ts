import { expect, test } from "playwright/test";

/**
 * CRUD pasien lewat UI: tambah klien, tambah hewan, ubah klien, lalu
 * arsipkan klien. Arsip klien harus ikut menyembunyikan hewannya.
 */
const RUN_ID = String(Date.now()).slice(-8);
const OWNER = `E2E CRUD Owner ${RUN_ID}`;
const OWNER_EDIT = `E2E CRUD Owner Edit ${RUN_ID}`;
const PHONE = `62813${RUN_ID}`;
const EMAIL = `e2e${RUN_ID}@klinik.test`;
const PET = `E2E CRUD Pet ${RUN_ID}`;

test("pasien CRUD: klien + hewan lalu arsip klien", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());

  await page.goto("/masuk");
  await page.locator("#email").fill("admin@klinik.test");
  await page.locator("#password").fill("Klinik123!");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 60_000 });

  await page.goto("/admin/pasien/klien");
  await page.getByRole("button", { name: "Tambah klien" }).click();
  const ownerDialog = page.getByRole("dialog");
  await expect(ownerDialog).toBeVisible();
  await ownerDialog.locator("#full_name").fill(OWNER);
  await ownerDialog.locator("#phone").fill(PHONE);
  await ownerDialog.locator("#email").fill(EMAIL);
  await ownerDialog.getByRole("button", { name: "Simpan klien" }).click();
  await expect(ownerDialog).toBeHidden({ timeout: 30_000 });

  const ownerRow = page.locator("li").filter({ hasText: OWNER }).first();
  await expect(ownerRow).toBeVisible({ timeout: 30_000 });
  await ownerRow.getByRole("link").first().click();
  await page.waitForURL(/\/admin\/pasien\/klien\/[0-9a-f-]+$/);

  await page.locator("summary", { hasText: "Tambah hewan" }).click();
  await page.locator("#name").fill(PET);
  await page.getByRole("button", { name: "Simpan hewan" }).click();
  await expect(page.getByText(PET, { exact: true }).first()).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: "Ubah klien" }).click();
  const editDialog = page.getByRole("dialog");
  await editDialog.locator("#full_name").fill(OWNER_EDIT);
  await editDialog.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(editDialog).toBeHidden({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: OWNER_EDIT })).toBeVisible({ timeout: 30_000 });

  // Arsip klien ada di halaman detail, bukan lagi di daftar.
  await page.goto("/admin/pasien/klien");
  const editedRow = page.locator("li").filter({ hasText: OWNER_EDIT }).first();
  await expect(editedRow).toBeVisible({ timeout: 30_000 });
  await editedRow.getByRole("link").first().click();
  await page.waitForURL(/\/admin\/pasien\/klien\/[0-9a-f-]+$/);
  // Urutan DOM: arsip klien di header, arsip hewan di kartu bawah.
  await page.getByRole("button", { name: "Arsipkan" }).first().click();
  await expect(page.locator("li").filter({ hasText: OWNER_EDIT })).toHaveCount(0, {
    timeout: 30_000,
  });

  await page.goto("/admin/pasien/hewan");
  await expect(page.getByText(PET, { exact: true })).toHaveCount(0);
});
