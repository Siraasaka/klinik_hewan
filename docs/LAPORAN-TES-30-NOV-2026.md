# Laporan Tes & Perbaikan — 30 November 2026

Ringkasan sesi pengujian menyeluruh sistem Klinik Hewan: apa yang dites,
alat yang dipakai, temuan, perbaikan, pembersihan database, dan cara
menjalankan ulang semua tes.

## 1. Hasil akhir

| Pengujian | Hasil |
| --- | --- |
| Unit test (Vitest) | 354/354 lolos |
| Validasi SQL migrasi | 59/59 valid |
| E2E Playwright (alur nyata, DB live) | 13/13 lolos |
| Aksesibilitas axe (WCAG 2 A/AA), 25 halaman | 0 pelanggaran |
| Smoke test semua halaman × 5 peran + tamu | 0 error konsol/JS |
| Link email asli (daftar, ubah sandi, undangan) | lolos, termasuk link dibuka pemindai dulu |
| Lighthouse (halaman publik) | Performa 88–92, Aksesibilitas 100, Best practices 93–100, SEO 100 |
| Advisor keamanan Supabase | tidak ada celah baru (lihat §5) |
| Review keamanan kode (skill `security-review`) | tidak ada temuan |

E2E yang dijalankan: `a11y` (publik, admin, portal), `audit-log`, `farmasi`,
`grooming`, `laporan`, `pasien-crud`, `portal`, `rawat-inap`, `vaksinasi`,
`visit-to-receipt` (booking publik → konfirmasi → check-in → triase →
Pemeriksaan → SOAP → resep → serah obat → kasir → struk 58/80/A5).

## 2. Temuan & perbaikan

### Autentikasi (email)
1. **Link email bisa jatuh ke halaman depan.** Saat email yang belum
   terverifikasi mendaftar ulang, Supabase memakai Site URL (bukan
   `emailRedirectTo`), sehingga link `/?token_hash=…` membuka landing tanpa
   verifikasi. **Perbaikan:** `src/proxy.ts` mengalihkan setiap URL yang
   membawa `token_hash` ke `/auth/konfirmasi`.
2. **Token sekali pakai bisa hangus oleh pemindai link email** (Gmail/Outlook
   membuka link lebih dulu). **Perbaikan:** halaman baru
   `/auth/konfirmasi` — verifikasi baru terjadi saat tombol diklik (server
   action `confirmEmailAction`, POST). Berlaku untuk verifikasi daftar,
   ubah sandi, dan undangan pegawai.
3. **Callback menulis "terverifikasi" walau verifikasi gagal.** Kini pesan
   `verifikasi-gagal` bila token ditolak. `/auth/callback` sekarang hanya
   menangani `?code` (PKCE).
4. **Tidak ada jalan keluar bila email belum diverifikasi.** Login kini
   menampilkan tombol **Kirim ulang tautan verifikasi**; pesan daftar
   menyebut "email yang paling baru".

### Antrean
5. **Panel "Sedang dilayani" tertahan pasien yang sedang diperiksa**, sehingga
   pasien berikutnya tidak bisa diisi tanda vital. Kini pasien yang sudah
   dipanggil tetapi belum punya tanda vital didahulukan
   (`selectActiveQueueRow(rows, vitalsDone)` + `listVisitIdsWithVitals`).

### Aksesibilitas (axe)
6. Teks hijau "Dibayar"/badge sukses kontras 3,95 → token `--success`
   digelapkan sedikit (`oklch(0.5 0.14 150)`).
7. Tabel yang bisa digeser horizontal tidak terjangkau keyboard →
   `tabIndex={0}` pada wadah tabel (`ui/table.tsx`, farmasi).
8. Tombol halaman nonaktif memakai `aria-label` pada `span` tanpa peran →
   `role="link"` (`pagination.tsx`).
9. Teks putih 80% di atas hijau (jam praktik, judul FAQ) kontras 3,94 → 90%.

### Keamanan header
10. Peta Google di landing melanggar CSP `frame-src` (masih report-only;
    akan rusak saat CSP ditegakkan) → `https://www.google.com` diizinkan.

### Lain-lain
11. Putaran (spinner) dobel di tombol masuk/daftar/sandi baru dihapus — sudah
    ditangani global oleh `Button` (`useFormStatus`).
12. Tes E2E yang basi diperbarui: booking wajib email, peran `owner` sudah
    dihapus, invoice batal tampil "-", check-in "Booked" hanya untuk booking
    hari ini (tes memakai Walk in), selesai periksa dari ruang periksa.

## 3. Pembersihan database (live)

- Dihapus: semua data uji E2E — klien/hewan berawalan "E2E", email
  `e2e*@klinik.test`, batch obat `E2E-*`, beserta kunjungan, tanda vital,
  rekam medis, resep, invoice, pembayaran, mutasi stok, dan permintaan
  booking terkait. Skrip: `scripts/hapus-data-uji.sql` (satu transaksi).
- Dihapus: akun uji yang tertahan belum terverifikasi.
- **Tidak** dihapus: `audit_logs` (jejak riwayat), data seed, akun staf,
  layanan, obat.
- Verifikasi setelah hapus: 0 hewan/kunjungan/mutasi stok/item invoice
  yatim, 0 stok minus.

Catatan: E2E menulis ke DB live. Setelah menjalankan E2E, jalankan
`scripts/hapus-data-uji.sql` di SQL Editor Supabase.

## 4. Cara menjalankan ulang semua tes

```bash
npm run check                 # typecheck + lint + unit test + validasi SQL
npm run build && npm start    # build produksi (jangan pakai dev untuk tes)
```

Di terminal lain:

```bash
# E2E + aksesibilitas, memakai Edge bawaan Windows (tanpa install browser)
E2E_BROWSER_CHANNEL=msedge E2E_BASE_URL=http://localhost:3000 npx playwright test

# Lighthouse (perlu path browser)
CHROME_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  npx lighthouse http://localhost:3000/ --only-categories=performance,accessibility,best-practices,seo
```

Syarat lokal: `.env.local` berisi `BOOKING_RATE_LIMIT_HMAC_SECRET` (acak, 32
byte hex) karena `next start` berjalan sebagai produksi. Vercel sudah punya.

Skill Claude Code yang dipakai: `security-review` (review keamanan perubahan).
Tersedia juga `code-review` (bug), `design:accessibility-review`, dan
`ponytail:ponytail-audit` (kode berlebihan).

## 5. Diketahui, belum dikerjakan

- **Perlindungan sandi bocor** (HaveIBeenPwned) di Supabase: hanya paket Pro.
- **WA (pengingat) & QRIS**: ditunda sesuai keputusan.
- **Fitur lupa email**: tidak dibuat (keputusan user).
- Advisor Supabase: 7 view `SECURITY DEFINER` dan 5 fungsi definer —
  disengaja (view publik hanya kolom aman; fungsi memeriksa peran di dalam).
  29 index belum terpakai (INFO; data masih kecil, dibiarkan).
- Lighthouse halaman admin belum diukur (butuh sesi login).
