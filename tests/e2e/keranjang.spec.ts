import { expect, test, type Browser, type Page } from "playwright/test";

const PASSWORD = "Klinik123!";
const RUN_ID = String(Date.now()).slice(-8);
const OWNER_NAME = `E2E Keranjang Owner ${RUN_ID}`;
const OWNER_PHONE = `0813${RUN_ID}`;
const PET_1 = `E2ECart1 ${RUN_ID}`;
const PET_2 = `E2ECart2 ${RUN_ID}`;
const MANUAL_DESC = `Item manual E2E ${RUN_ID}`;
const MANUAL_LABEL = `Label Struk E2E ${RUN_ID}`;
const GRATIS_DESC = `Item gratis E2E ${RUN_ID}`;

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

test("klien cepat tanpa email + keranjang sampai invoice terkunci", async ({ browser }) => {
  test.setTimeout(600_000);
  const admin = await login(browser, "admin@klinik.test");
  await admin.goto("/admin/pasien/klien");
  await admin.getByRole("button", { name: "Tambah klien" }).click();
  const ownerDialog = admin.getByRole("dialog");
  await expect(ownerDialog).toBeVisible();
  await ownerDialog.locator("#full_name").fill(OWNER_NAME);
  await ownerDialog.locator("#phone").fill(OWNER_PHONE);
  await ownerDialog.locator("#pet_names").fill(`${PET_1}, ${PET_2}`);
  await ownerDialog.getByRole("button", { name: "Simpan klien" }).click();
  await expect(ownerDialog).toBeHidden({ timeout: 30_000 });
  await admin.goto(`/admin/pasien/klien?q=${encodeURIComponent(OWNER_NAME)}`);
  const ownerRow = admin.locator("li").filter({ hasText: OWNER_NAME }).first();
  await expect(ownerRow).toBeVisible({ timeout: 30_000 });
  await expect(ownerRow).toContainText("2 hewan");
  await admin.context().close();

  const receptionist = await login(browser, "resepsi@klinik.test");
  await receptionist.goto("/admin/antrean");
  await receptionist.getByRole("button", { name: "Tambah pasien" }).click();
  await expect(
    receptionist.getByRole("heading", { name: "Tambah pasien ke antrean", level: 2 }),
  ).toBeVisible();
  const checkInForm = receptionist.locator("form", {
    has: receptionist.locator("#walk-pet"),
  });
  await receptionist.locator("#walk-pet").click();
  await receptionist.getByRole("textbox", { name: "Cari hewan" }).fill(PET_1);
  await receptionist.getByRole("button", { name: new RegExp(PET_1) }).first().click();
  await expect(receptionist.locator("#walk-pet")).toContainText(PET_1);
  const serviceSelect = receptionist.locator("#walk-service");
  const periksa = await serviceSelect
    .locator("option", { hasText: "Periksa umum" })
    .first()
    .getAttribute("value");
  await serviceSelect.selectOption(periksa!);
  await checkInForm.getByRole("button", { name: "Masukkan antrean" }).click();
  await expect(
    receptionist.locator("li[data-queue-number]").filter({ hasText: PET_1 }),
  ).toBeVisible({ timeout: 30_000 });
  await receptionist.context().close();

  const vet = await login(browser, "dokter@klinik.test");
  await vet.goto("/admin/antrean");
  const vetRow = vet.locator("li[data-queue-number]").filter({ hasText: PET_1 });
  await expect(vetRow).toBeVisible();
  await vetRow.getByRole("button", { name: "Panggil", exact: true }).click();
  const activePanel = vet.getByTestId("active-patient");
  await expect(activePanel.getByText(PET_1)).toBeVisible({ timeout: 30_000 });
  await activePanel.getByLabel(/Suhu/).fill("38.5");
  await activePanel.getByLabel(/Denyut/).fill("120");
  await activePanel.getByLabel(/Napas/).fill("30");
  await activePanel.getByLabel(/Berat/).fill("4.2");
  await activePanel.getByLabel(/BCS/).fill("5");
  await activePanel.getByLabel(/CRT/).fill("1.5");
  await activePanel.getByLabel(/Membran mukosa/).fill("pink");
  await activePanel.getByRole("button", { name: "Simpan tanda vital" }).click();

  await vet.goto("/admin/pemeriksaan");
  const examLink = vet.getByRole("link", { name: new RegExp(PET_1) }).first();
  await expect(examLink).toBeVisible({ timeout: 30_000 });
  await examLink.click();
  await vet.waitForURL(/\/admin\/pemeriksaan\/[0-9a-f-]+/);
  const examUrl = vet.url();

  await vet.getByRole("link", { name: "Keranjang", exact: true }).click();
  await vet.locator("#cart_description").fill(MANUAL_DESC);
  await vet.locator("#cart_label").fill(MANUAL_LABEL);
  await vet.locator("#cart_price").fill("15000");
  await vet.getByRole("button", { name: "Tambahkan" }).click();
  await expect(vet.getByText("Item masuk keranjang.")).toBeVisible({ timeout: 30_000 });

  const manualItem = vet.locator("li").filter({ hasText: MANUAL_LABEL });
  await expect(manualItem).toBeVisible();
  await manualItem.getByLabel("Harga (Rp)").fill("20000");
  await manualItem.getByRole("button", { name: "Ubah" }).click();
  await expect(manualItem).toContainText("20.000", { timeout: 30_000 });

  await vet.locator("#cart_description").fill(GRATIS_DESC);
  await vet.getByLabel(/Gratiskan/).check();
  await vet.getByRole("button", { name: "Tambahkan" }).click();
  await expect(vet.getByText("Item masuk keranjang.")).toBeVisible({ timeout: 30_000 });
  const gratisItem = vet.locator("li").filter({ hasText: GRATIS_DESC });
  await expect(gratisItem).toBeVisible();
  await expect(gratisItem).toContainText("Gratis");

  await vet.getByRole("button", { name: "Selesai", exact: true }).click();
  await expect(vet.getByRole("button", { name: "Selesai", exact: true })).toBeHidden({
    timeout: 30_000,
  });
  await vet.context().close();

  const cashier = await login(browser, "resepsi@klinik.test");
  await cashier.goto("/admin/kasir");
  const billRow = cashier.locator("tr").filter({ hasText: PET_1 });
  await expect(billRow).toBeVisible({ timeout: 30_000 });
  await billRow.getByRole("button", { name: "Buat invoice" }).click();
  await cashier.waitForURL(/\/admin\/kasir\/[0-9a-f-]{36}/);
  await expect(cashier.getByText(MANUAL_LABEL)).toBeVisible({ timeout: 30_000 });
  await expect(cashier.getByText(GRATIS_DESC)).toBeVisible();
  await cashier.context().close();

  const vetAgain = await login(browser, "dokter@klinik.test");
  await vetAgain.goto(`${examUrl}?tab=keranjang`);
  await expect(vetAgain.getByText(/sudah dibuat kasir/)).toBeVisible({ timeout: 30_000 });
  await vetAgain.context().close();
});
