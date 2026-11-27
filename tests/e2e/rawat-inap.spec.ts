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

  await page.getByRole("button", { name: "Tambah hunian" }).click();
  const staySheet = page.getByRole("dialog");
  await expect(page.getByRole("heading", { name: "Hunian dan catatan harian", level: 2 })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Catatan harian", level: 2, exact: true }),
  ).toBeVisible();

  // Pilih kandang yang belum terpakai supaya unique index tidak menolak.
  const usedKennels = await page
    .locator("li[data-stay-id]")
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

  const notes = `E2E rawat inap ${Date.now()}`;
  const dailyNote = `Suhu 38.4, nafsu makan baik ${Date.now()}`;

  await page.locator("#pet_id").selectOption(petOption.value);
  await page.locator("#kennel_id").selectOption(freeKennel!.value);
  await page.locator("#stay_kind").selectOption("inap");
  await page.locator("#admitted_on").fill(todayWib());
  await page.locator("#daily_rate").fill("150000");
  await page.locator("#notes").fill(notes);
  await page.getByRole("button", { name: "Catat hunian" }).click();
  await expect(page.getByText("Hunian berhasil dicatat.")).toBeVisible();

  const stayRow = page.locator("li[data-stay-id]").filter({ hasText: notes });
  await expect(stayRow).toBeVisible();
  await expect(stayRow).toContainText(petOption.name.split(" · ")[0]);
  await expect(stayRow).toContainText(`kandang ${freeKennel!.code}`);
  const stayId = await stayRow.getAttribute("data-stay-id");

  // Tutup lalu buka lagi supaya pilihan hunian memuat data terbaru.
  await page.keyboard.press("Escape");
  await expect(staySheet).toBeHidden();
  await page.getByRole("button", { name: "Tambah hunian" }).click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Catatan harian", level: 2, exact: true }),
  ).toBeVisible();

  try {
    await page.locator("#stay_id").selectOption(stayId!);
    await page.locator("#note_kind").selectOption("vitals");
    await page.locator("#body").fill(dailyNote);
    await page.getByRole("button", { name: "Simpan catatan" }).click();
    await expect(page.getByText("Catatan harian tersimpan.")).toBeVisible();
    await expect(stayRow).toContainText(dailyNote);
    await expect(stayRow).toContainText("Tanda vital");
  } finally {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    // Selalu kosongkan kandang, termasuk saat assertion di atas gagal.
    if (await stayRow.count()) {
      await stayRow.getByRole("button", { name: "Pulangkan" }).click();
      await expect(stayRow).toHaveCount(0);
    }
  }

  await expect(page.locator("li[data-stay-id]").filter({ hasText: notes })).toHaveCount(0);
  await expect(page.getByText("Riwayat hunian")).toBeVisible();
  await expect(page.getByText(/· Pulang/).first()).toBeVisible();
});
