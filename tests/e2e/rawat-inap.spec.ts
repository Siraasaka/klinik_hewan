import { expect, test } from "playwright/test";

function todayWib() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

test("rawat inap: catat hunian, catatan harian, lalu pulangkan", async ({ page }) => {
  await page.goto("/masuk");
  await page.locator("#email").fill("dokter@klinik.test");
  await page.locator("#password").fill("Klinik123!");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/admin(\/|$)/, { timeout: 60_000 });
  await page.goto("/admin/rawat-inap");

  await expect(page.getByRole("heading", { name: "Rawat inap & penitipan", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Rawat inap baru" }).click();
  const staySheet = page.getByRole("dialog");
  await expect(page.getByRole("heading", { name: "Rawat inap baru", level: 2 })).toBeVisible();

  // Pilih kandang yang belum terpakai supaya unique index tidak menolak.
  const usedKennels = await page
    .locator("tr[data-stay-id]")
    .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-active-kennel") ?? ""));
  const kennelOptions = await page
    .locator('#kennel_id option:not([value=""])')
    .evaluateAll((options) =>
      options.map((option) => ({
        value: (option as HTMLOptionElement).value,
        code: (option.textContent ?? "").split(" · ")[0],
      })),
    );
  const freeKennel = kennelOptions.find((option) => !usedKennels.includes(option.code));
  test.skip(!freeKennel, "Semua kandang sedang terisi.");

  const petOption = await page
    .locator('#pet_id option:not([value=""])')
    .first()
    .evaluate((option) => ({ value: (option as HTMLOptionElement).value, name: option.textContent ?? "" }));
  test.skip(!petOption.value, "Belum ada hewan untuk dirawat inap.");

  const petName = petOption.name.split(" · ")[0];
  const dailyNote = `Suhu 38.4, nafsu makan baik ${Date.now()}`;

  await page.locator("#pet_id").selectOption(petOption.value);
  await page.locator("#kennel_id").selectOption(freeKennel!.value);
  await page.locator("#stay_kind").selectOption("inap");
  await page.locator("#admitted_on").fill(todayWib());
  await page.locator("#daily_rate").fill("150000");
  await page.getByRole("button", { name: "Catat hunian" }).click();
  await expect(page.getByText("Hunian berhasil dicatat.")).toBeVisible();

  const stayRow = page.locator("tr[data-stay-id]").filter({ hasText: petName }).first();
  await expect(stayRow).toBeVisible();
  await expect(stayRow).toContainText(freeKennel!.code);
  const stayId = await stayRow.getAttribute("data-stay-id");

  await page.keyboard.press("Escape");
  await expect(staySheet).toBeHidden();

  try {
    await stayRow.getByRole("button", { name: "Catatan" }).click();
    const noteSheet = page.getByRole("dialog");
    await expect(
      noteSheet.getByRole("heading", { name: `Catatan harian · ${petName}`, level: 2 }),
    ).toBeVisible();

    await noteSheet.locator('select[name="kind"]').selectOption("vitals");
    await noteSheet.locator('textarea[name="body"]').fill(dailyNote);
    await noteSheet.getByRole("button", { name: "Simpan catatan" }).click();
    await expect(page.getByText("Catatan harian tersimpan.")).toBeVisible();
    await expect(noteSheet).toContainText(dailyNote);
    await expect(noteSheet).toContainText("Tanda vital");

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  } finally {
    // Selalu kosongkan kandang, termasuk saat assertion di atas gagal.
    if (await stayRow.count()) {
      await stayRow.getByRole("button", { name: "Pulangkan" }).click();
      await expect(stayRow).toHaveCount(0);
    }
  }

  await expect(page.locator("tr[data-stay-id]").filter({ hasText: petName })).toHaveCount(0);
  await expect(page.getByText("Riwayat rawat inap")).toBeVisible();
  await expect(page.getByText(/· Pulang/).first()).toBeVisible();
  expect(stayId).toBeTruthy();
});
