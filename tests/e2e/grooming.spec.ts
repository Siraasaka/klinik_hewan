import { expect, test } from "playwright/test";

function todayWib() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

test("grooming: jadwalkan, mulai, lalu selesaikan", async ({ page }) => {
  await page.goto("/masuk");
  await page.locator("#email").fill("resepsi@klinik.test");
  await page.locator("#password").fill("Klinik123!");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 60_000 });
  await page.goto("/admin/grooming");

  await expect(page.getByRole("main").getByRole("heading", { name: "Grooming", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Jadwalkan grooming" }).click();
  const scheduleSheet = page.getByRole("dialog");
  await expect(scheduleSheet).toBeVisible();

  const petOption = await page
    .locator('#pet_id option:not([value=""])')
    .first()
    .evaluate((option) => ({
      value: (option as HTMLOptionElement).value,
      name: (option.textContent ?? "").split(" · ")[0],
    }));
  test.skip(!petOption.value, "Belum ada hewan untuk di-grooming.");

  const serviceValue = await page
    .locator('#service_id option:not([value=""])')
    .first()
    .getAttribute("value");
  test.skip(!serviceValue, "Belum ada layanan grooming di master layanan.");

  const notes = `E2E grooming ${Date.now()}`;

  await page.locator("#pet_id").selectOption(petOption.value);
  await page.locator("#service_id").selectOption(serviceValue!);
  await page.locator("#scheduled_at").fill(`${todayWib()}T10:00`);
  await page.locator("#notes").fill(notes);
  await page.getByRole("button", { name: "Simpan jadwal" }).click();
  await expect(page.getByText("Jadwal grooming tersimpan.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(scheduleSheet).toBeHidden();

  const activeRow = page.locator("li[data-booking-id]").filter({ hasText: notes });
  await expect(activeRow).toBeVisible();
  await expect(activeRow).toContainText(petOption.name);
  const bookingId = await activeRow.getAttribute("data-booking-id");

  await activeRow.locator('select[name="status"]').selectOption("in_progress");
  await activeRow.getByRole("button", { name: "Ubah status" }).click();
  await expect(page.getByText("Status grooming diperbarui.").first()).toBeVisible();

  const inProgressRow = page.locator(`li[data-booking-id="${bookingId}"]`);
  await expect(inProgressRow).toContainText("Dikerjakan");

  await inProgressRow.locator('select[name="status"]').selectOption("done");
  await inProgressRow.getByRole("button", { name: "Ubah status" }).click();

  const doneRow = page.locator(`li[data-booking-id="${bookingId}"]`);
  await expect(doneRow).toContainText("Selesai");
  await expect(page.getByText("Riwayat", { exact: true })).toBeVisible();
});
