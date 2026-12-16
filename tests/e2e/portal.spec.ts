import { expect, test } from "playwright/test";

test("portal klien: beranda, booking, kartu vaksin, tagihan", async ({ page }) => {
  await page.goto("/masuk");
  await page.locator("#email").fill("klien@klinik.test");
  await page.locator("#password").fill("Klinik123!");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/portal(\/|$)/, { timeout: 60_000 });

  // Tur klien terbuka otomatis pada kunjungan pertama; tutup agar tidak menutupi tautan.
  await page.getByRole("button", { name: "Lewati" }).click({ timeout: 3_000 }).catch(() => {});
  await expect(page.getByRole("heading", { name: /^Halo, / })).toBeVisible();
  await expect(page.getByText("Hewan saya", { exact: true })).toBeVisible();
  await expect(page.getByText("Kunjungan berikutnya", { exact: true })).toBeVisible();
  await expect(page.getByText("Tagihan terbuka", { exact: true })).toBeVisible();

  // Riwayat digabung ke Booking: status permintaan + riwayat di satu halaman.
  await page.getByRole("link", { name: "Booking", exact: true }).first().click();
  await page.waitForURL(/\/portal\/booking/);
  await expect(page.getByRole("heading", { name: "Booking", exact: true })).toBeVisible();
  await expect(page.getByText("Riwayat booking", { exact: true })).toBeVisible();

  // Pilih jadwal dari portal → "Kembali" balik ke Booking portal, bukan landing.
  await page.getByRole("link", { name: "Booking baru" }).click();
  await page.waitForURL(/\/booking(\?|$)/);
  await expect(page.getByRole("heading", { name: "Booking jadwal" })).toBeVisible();
  // Sesi klien aktif: halaman booking mendeteksi akun (form memakai data akun).
  await expect(
    page.getByText("Data kamu dan hewanmu sudah terisi dari akun."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Kembali" }).click();
  await page.waitForURL(/\/portal\/booking/);

  // Kabar rawat inap: halaman read-only dari boarding_logs (RLS per pemilik).
  await page.goto("/portal/kabar");
  await expect(page.getByRole("heading", { name: "Kabar", exact: true })).toBeVisible();
  await expect(
    page
      .getByText("Tidak ada hewan yang sedang dirawat atau dititipkan.")
      .or(page.getByText(/Kandang|Belum ada catatan harian/).first()),
  ).toBeVisible();

  await page.goto("/portal");
  const cardLinks = page.locator('a[href^="/portal/vaksin/"]');
  test.skip((await cardLinks.count()) === 0, "Fixture klien belum punya hewan.");
  // Kartu hewan di Beranda: nama hewan di span berkelas font-heading.
  const petName = ((await cardLinks.first().locator(".font-heading").first().textContent()) ?? "").trim();
  await cardLinks.first().click();
  await page.waitForURL(/\/portal\/vaksin\//);
  await expect(page.getByRole("heading", { name: `Kartu vaksin ${petName}` })).toBeVisible();
  await expect(page.getByText("Riwayat vaksinasi", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Belum ada catatan vaksinasi.").or(page.locator("main article").filter({ hasText: "Booster berikutnya" }).first()),
  ).toBeVisible();

  await page.goto("/portal/tagihan");
  await expect(page.getByRole("heading", { name: "Tagihan", exact: true })).toBeVisible();
  const invoiceNumber = page.getByText(/INV-\d{8}-\d{4}/).first();
  if (await invoiceNumber.count()) {
    // Invoice dibatalkan menampilkan "-" sebagai nominal.
    await expect(page.locator("main").getByText(/^(Sisa )?Rp\s?[\d.]+$|^-$/).first()).toBeVisible();
    await expect(invoiceNumber).toBeVisible();
    await expect(page.getByText(/Terbit|Sebagian|Lunas|Dibatalkan/).first()).toBeVisible();
  } else {
    await expect(page.getByText(/Belum ada tagihan/i).first()).toBeVisible();
  }

  // Hewan milik klien lain tidak boleh terbuka lewat URL langsung (RLS).
  await page.goto("/portal/vaksin/bbbbbbbb-3333-4333-8333-333333333333");
  await expect(page.getByRole("heading", { name: /Kartu vaksin/ })).toHaveCount(0);

  // Akun klien tidak boleh masuk area staf.
  await page.goto("/admin");
  await page.waitForURL(/\/portal(\/|$)/, { timeout: 30_000 });
});
