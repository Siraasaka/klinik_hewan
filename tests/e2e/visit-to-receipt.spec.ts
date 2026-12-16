import { expect, test, type Browser, type Page } from "playwright/test";

/**
 * E2E satu pasien dari booking publik sampai struk.
 *
 * Alur yang diuji lewat UI sungguhan (bukan API):
 *   booking publik → konfirmasi staf → check-in → panggil → triase di panel
 *   → mulai periksa di /admin/pemeriksaan → SOAP → resep → approve dosis → dispense
 *   → invoice → bayar → struk 58/80/A5.
 *
 * Fixture memakai identitas unik tiap run. Ini mencegah booking/kunjungan stale
 * dari run sebelumnya mengubah hasil test; data klinis tetap append-only.
 */

const PASSWORD = "Klinik123!";
const RUN_ID = String(Date.now()).slice(-8);
const OWNER_NAME = `E2E Owner ${RUN_ID}`;
const OWNER_PHONE = `62812${RUN_ID}`;
const PET_NAME = `E2E Pet ${RUN_ID}`;

/** Tanggal praktik berikutnya (Senin–Sabtu), dihitung dalam zona WIB. */
function nextPracticeDate(): string {
  for (let offset = 1; offset <= 8; offset += 1) {
    const iso = new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", {
      timeZone: "Asia/Jakarta",
    });
    const weekday = new Date(`${iso}T12:00:00+07:00`).getUTCDay();
    if (weekday >= 1 && weekday <= 6) return iso;
  }
  throw new Error("Tidak menemukan hari praktik dalam 8 hari ke depan.");
}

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

test("booking publik sampai struk 58/80/A5", async ({ browser }) => {
  // ── 1. Booking publik (tanpa akun) ────────────────────────────────────────
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  const practiceDate = nextPracticeDate();

  await guest.goto(`/booking?tanggal=${practiceDate}`);
  await expect(guest.getByRole("heading", { name: "Booking jadwal" })).toBeVisible();

  // Slot pertama yang masih kosong.
  const slotLinks = guest.locator('a[href*="/booking?tanggal="][href*="jam="]');
  await expect(slotLinks.first()).toBeVisible({ timeout: 30_000 });
  const slotHref = await slotLinks.first().getAttribute("href");
  if (!slotHref) throw new Error("Tidak ada slot booking yang tersedia.");
  const slotTime = new URL(slotHref, "http://localhost").searchParams.get("jam");
  if (!slotTime) throw new Error("Slot tanpa jam.");
  await slotLinks.first().click();

  await guest.locator("#booking-pet").fill(PET_NAME);
  await guest.locator("#booking-species").selectOption("kucing");
  await guest.locator("#booking-owner").fill(OWNER_NAME);
  await guest.locator("#booking-phone").fill(OWNER_PHONE);
  await guest.locator("#booking-email").fill(`e2e${RUN_ID}@klinik.test`);
  await guest.locator("#booking-service").selectOption({ label: "Periksa umum" });
  await guest.locator("#booking-complaint").fill(`E2E ${RUN_ID}: kontrol rutin.`);
  await guest.getByRole("button", { name: "Kirim permintaan booking" }).click();

  await expect(guest.getByText("Permintaan diterima")).toBeVisible();
  const reference = (await guest.getByText(/BK-\d{8}-[A-Z0-9]{6}/).first().textContent())?.trim();
  expect(reference).toMatch(/^BK-\d{8}-[A-Z0-9]{6}$/);
  await guestContext.close();

  // ── 2. Resepsionis mengonfirmasi booking ──────────────────────────────────
  const receptionist = await login(browser, "resepsi@klinik.test");
  await receptionist.goto("/admin/antrean");
  await receptionist.getByRole("button", { name: "Tinjau permintaan" }).click();

  const pendingRequest = receptionist.locator(`[data-booking-reference="${reference}"]`);
  await expect(pendingRequest).toBeVisible();
  await pendingRequest.locator('select[name="decision"]').selectOption("confirm");
  await pendingRequest.getByRole("button", { name: "Simpan" }).click();
  // Booking yang sudah diputuskan keluar dari daftar pending di sheet.
  await expect(pendingRequest).toHaveCount(0, { timeout: 30_000 });

  // ── 3. Check-in booking → nomor antrean ───────────────────────────────────
  await receptionist.goto("/admin/antrean");
  await receptionist.getByRole("button", { name: "Tambah pasien" }).click();
  await expect(
    receptionist.getByRole("heading", { name: "Tambah pasien ke antrean", level: 2 }),
  ).toBeVisible();
  // Check-in "Booked" hanya untuk booking HARI INI, sedangkan tes memesan hari
  // praktik berikutnya. Klien & hewan sudah dibuat saat konfirmasi, jadi hewan
  // yang sama dimasukkan lewat jalur Walk in.
  const checkInForm = receptionist.locator("form", {
    has: receptionist.locator("#walk-pet"),
  });
  await receptionist.locator("#walk-pet").click();
  await receptionist.getByRole("textbox", { name: "Cari hewan" }).fill(PET_NAME);
  await receptionist.getByRole("button", { name: new RegExp(PET_NAME) }).first().click();
  await expect(
    receptionist.locator("#walk-pet"),
    "hewan hasil konfirmasi booking ada di daftar walk-in",
  ).toContainText(PET_NAME);
  const serviceSelect = receptionist.locator("#walk-service");
  const periksa = await serviceSelect.locator("option", { hasText: "Periksa umum" }).first().getAttribute("value");
  await serviceSelect.selectOption(periksa!);

  // Nomor antrean baru = nomor tertinggi setelah check-in. Pesan sukses tidak
  // bisa diandalkan karena form booking langsung unmount saat revalidasi.
  // Sejak UI antrean memakai kartu (bukan tabel), nomor dibaca dari atribut.
  const queueItems = receptionist.locator("li[data-queue-number]");
  const readQueueNumbers = async () =>
    (
      await queueItems.evaluateAll((els) =>
        els.map((el) => Number(el.getAttribute("data-queue-number"))),
      )
    ).filter((value) => Number.isInteger(value));
  const maxBefore = Math.max(0, ...(await readQueueNumbers()));

  await checkInForm.getByRole("button", { name: "Masukkan antrean" }).click();

  let queueLabel = "";
  await expect
    .poll(
      async () => {
        const numbers = await readQueueNumbers();
        const max = Math.max(0, ...numbers);
        if (max > maxBefore) queueLabel = String(max).padStart(2, "0");
        return max;
      },
      { timeout: 30_000 },
    )
    .toBeGreaterThan(maxBefore);
  expect(queueLabel).toMatch(/^\d{2}$/);
  await receptionist.context().close();

  // ── 4. Dokter: panggil → triase di panel → mulai periksa (medis) → SOAP → resep ─
  const vet = await login(browser, "dokter@klinik.test");

  // Pastikan stok Amoxicillin cukup; run berulang menghabiskan batch seed.
  await vet.goto("/admin/farmasi");
  await vet.getByRole("button", { name: "Terima stok" }).click();
  const receiveSheet = vet.getByRole("dialog");
  const amoxicillin = await receiveSheet
    .locator("#receive-drug option", { hasText: "Amoxicillin" })
    .getAttribute("value");
  if (!amoxicillin) throw new Error("Amoxicillin tidak ada di master obat.");
  await receiveSheet.locator("#receive-drug").selectOption(amoxicillin);
  await receiveSheet.locator("#receive-batch").fill(`E2E-RX-${RUN_ID}`);
  await receiveSheet.locator("#receive-expiry").fill("2030-12-31");
  await receiveSheet.locator("#receive-quantity").fill("10");
  await receiveSheet.locator("#receive-cost").fill("0");
  await receiveSheet.locator("#receive-supplier").fill("Uji E2E");
  await receiveSheet.getByRole("button", { name: "Terima stok" }).click();
  await expect(vet.getByText(/Stok diterima/)).toBeVisible({ timeout: 30_000 });
  await vet.keyboard.press("Escape");
  await expect(receiveSheet).toBeHidden();

  await vet.goto("/admin/antrean");

  const vetRow = vet
    .locator("li[data-queue-number]")
    .filter({ hasText: queueLabel })
    .filter({ hasText: PET_NAME });
  await expect(vetRow).toBeVisible();

  // Baris antrean hanya memanggil; triase (tanda vital) diisi di panel
  // "Sedang dilayani" setelah pasien dipanggil.
  await vetRow.getByRole("button", { name: "Panggil", exact: true }).click();
  const activePanel = vet.getByTestId("active-patient");
  await expect(activePanel.getByText(PET_NAME)).toBeVisible({ timeout: 30_000 });

  await activePanel.getByLabel(/Suhu/).fill("38.5");
  await activePanel.getByLabel(/Denyut/).fill("120");
  await activePanel.getByLabel(/Napas/).fill("30");
  await activePanel.getByLabel(/Berat/).fill("4.2");
  await activePanel.getByLabel(/BCS/).fill("5");
  await activePanel.getByLabel(/CRT/).fill("1.5");
  await activePanel.getByLabel(/Membran mukosa/).fill("pink");
  await activePanel.getByRole("button", { name: "Simpan tanda vital" }).click();
  // Setelah tanda vital tersimpan, panel antrean pindah ke pasien berikutnya;
  // pasien ini muncul di menu Pemeriksaan (terpisah dari antrean).
  const examLink = vet.getByRole("link", { name: new RegExp(PET_NAME) }).first();
  await expect(async () => {
    await vet.goto("/admin/pemeriksaan");
    await expect(examLink).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await examLink.click();
  await vet.waitForURL(/\/admin\/pemeriksaan\/[0-9a-f-]+/);

  await vet.getByRole("button", { name: "Mulai periksa" }).click();
  await expect(vet.getByRole("button", { name: "Selesai periksa" })).toBeVisible({
    timeout: 30_000,
  });

  // Rekam medis SOAP
  await vet.getByLabel(/Subjektif/).fill(`E2E ${RUN_ID}: nafsu makan menurun.`);
  await vet.getByLabel(/Objektif/).fill("E2E: mukosa pink, CRT 1,5 detik.");
  await vet.getByLabel(/Asesmen/).fill("E2E: dehidrasi ringan.");
  await vet.getByLabel(/Rencana/).fill("E2E: cairan oral, kontrol 3 hari.");
  await vet.getByRole("button", { name: "Simpan SOAP" }).click();
  await expect(vet.getByText("Rekam medis disimpan.")).toBeVisible({ timeout: 30_000 });

  // Diagnosis + tindakan (audit diagnosis.create / treatment.create).
  await vet.reload();
  await vet.locator("summary").filter({ hasText: "Diagnosis" }).first().click();
  await vet.locator("#diag-name-0").fill(`E2E gastroenteritis ${RUN_ID}`);
  await vet.getByRole("button", { name: "Tambah Diagnosis" }).click();
  await expect(vet.getByText(`E2E gastroenteritis ${RUN_ID}`)).toBeVisible({ timeout: 30_000 });
  await vet.reload();
  await vet.locator("summary").filter({ hasText: "Tindakan" }).first().click();
  await vet.locator("#tx-name-0").fill(`E2E infus cairan ${RUN_ID}`);
  await vet.getByRole("button", { name: "Tambah Tindakan" }).click();
  await expect(vet.getByText(`E2E infus cairan ${RUN_ID}`)).toBeVisible({ timeout: 30_000 });

  // Resep: draft → item → approve dosis → final → dispense
  await vet.getByRole("button", { name: "Buat Resep Draft" }).click();
  await expect(vet.getByRole("button", { name: "Tambah Item" })).toBeVisible({ timeout: 30_000 });
  await vet.reload();

  await vet.locator("#rx-drug").click();
  await vet.getByRole("option", { name: /Amoxicillin/ }).click();
  await vet.locator("#rx-frequency").fill("2×1");
  await vet.locator("#rx-duration").fill("5");
  await vet.locator("#rx-quantity").fill("10");
  await vet.getByRole("button", { name: "Tambah Item" }).click();
  await expect(vet.getByRole("button", { name: "Setujui Dosis" })).toBeVisible({ timeout: 30_000 });
  await vet.reload();

  await vet.locator('input[name="approved_dose_mg"]').fill("50");
  await vet.getByRole("button", { name: "Setujui Dosis" }).click();
  await expect(vet.getByRole("button", { name: "Finalkan Resep" })).toBeVisible({
    timeout: 30_000,
  });
  await vet.reload();

  await vet.getByRole("button", { name: "Finalkan Resep" }).click();
  await expect(vet.getByRole("button", { name: "Serahkan Obat" })).toBeVisible({
    timeout: 30_000,
  });
  await vet.reload();

  await vet.getByRole("button", { name: "Serahkan Obat" }).click();
  await expect(vet.getByText("Diserahkan", { exact: true })).toBeVisible({ timeout: 30_000 });

  // Selesai periksa dari ruang periksa → menunggu bayar di antrean.
  const examUrl = vet.url();
  await vet.goto(examUrl);
  await vet.getByRole("button", { name: "Selesai periksa" }).click();
  await expect(vet.getByText("Menunggu bayar").first()).toBeVisible({ timeout: 30_000 });
  await vet.goto("/admin/antrean");
  await expect(
    vet
      .locator("li[data-queue-number]")
      .filter({ hasText: PET_NAME })
      .getByText("Menunggu bayar", { exact: true }),
  ).toBeVisible({ timeout: 30_000 });
  await vet.context().close();

  // ── 5. Kasir: invoice → bayar → struk ─────────────────────────────────────
  const cashier = await login(browser, "resepsi@klinik.test");
  await cashier.goto("/admin/kasir");

  const billRow = cashier.locator("tr", { hasText: PET_NAME }).filter({ hasText: queueLabel });
  await billRow.getByRole("button", { name: "Buat invoice" }).click();
  await cashier.waitForURL(/\/admin\/kasir\/[0-9a-f-]{36}/);
  const invoiceId = new URL(cashier.url()).pathname.split("/").filter(Boolean).at(-1);
  expect(invoiceId).toBeTruthy();

  const invoiceNumber = (await cashier.getByText(/INV-\d{8}-\d{4}/).first().textContent())?.trim();
  expect(invoiceNumber).toMatch(/^INV-\d{8}-\d{4}$/);

  await expect(cashier.getByText("Layanan: Periksa umum")).toBeVisible();
  await expect(cashier.getByText("Obat: Amoxicillin")).toBeVisible();

  await cashier.locator('select[name="method"]').selectOption("transfer");
  await cashier.locator("#notes").fill("E2E transfer");
  await cashier.getByRole("button", { name: "Catat pembayaran" }).click();
  await expect(cashier.getByText("Lunas", { exact: true }).first()).toBeVisible({
    timeout: 30_000,
  });

  // Struk tiga format
  for (const format of ["58", "80", "a5"] as const) {
    await cashier.goto(`/admin/kasir/${invoiceId}/struk?format=${format}`);
    await expect(cashier.getByText("STRUK PEMBAYARAN")).toBeVisible();
    await expect(cashier.getByText(invoiceNumber!)).toBeVisible();
    await expect(
      cashier.getByText(`Struk ${format === "a5" ? "A5" : `${format} mm`}`),
    ).toBeVisible();
  }

  await cashier.context().close();
});
