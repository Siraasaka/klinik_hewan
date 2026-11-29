# QA Report — Klinik Hewan

Tanggal: 29 November 2026

## Ringkasan

Status keseluruhan: **BLOCKED — belum siap dinyatakan siap produksi**.

Bukti current-run:

- **PASS** typecheck (`next typegen && tsc --noEmit`).
- **PASS dengan warning** lint: 0 error; 2 warning pada QRIS `<img>`.
- **PASS** unit/domain tests: 311 test pada 25 file.
- **PASS** validasi SQL: 48/48 migration dan seed valid.
- **PASS** build aplikasi.
- **PASS** `npm audit --omit=dev`: 0 vulnerability.
- **BLOCKED** Playwright: `npm run test:e2e` timeout pada 120 dan 360 detik tanpa report.
- **BLOCKED** browser smoke: `npm run dev` tidak membuat `/masuk` merespons.

Catatan `PROGRESS.md` tentang E2E historis tidak dianggap sebagai verifikasi
ulang current-run.

## Pemetaan sistem

Teknologi: Next.js 16.4.6 App Router, React 19, TypeScript, Tailwind v4,
Supabase Auth/Postgres/PostgREST/RPC/RLS, Vitest, Playwright, adapter notifikasi
WhatsApp dan pembayaran.

Role: pengunjung publik, klien, resepsionis, dokter, paramedis, owner/admin,
serta worker `service_role`.

Route utama: `/`, `/booking`, `/masuk`, `/portal`, `/admin`, `/admin/jadwal`,
`/admin/antrean`, pasien/pemilik/hewan, medis, farmasi, kasir/struk,
vaksinasi/kartu, rawat inap, grooming, laporan, audit log, pengaturan, pegawai,
dan endpoint PDF pendapatan.

Invariant yang diperiksa secara statis: approval dosis dokter, uang integer
rupiah, stok hanya lewat ledger, rekam medis append-only, transisi status server,
RLS, dan audit aksi sensitif.

## Matriks test case

| ID | Area | Status | Bukti/catatan |
|---|---|---|---|
| QA-001 | Typecheck | PASS | `npm run check` berhasil pada tahap ini |
| QA-002 | Lint | PASS* | 0 error; warning gambar QRIS |
| QA-003 | Unit/domain + negative rules | PASS | 311/311 lulus |
| QA-004 | SQL migration + seed | PASS | 48/48 valid |
| QA-005 | Production build | PASS | build selesai |
| QA-006 | Dependency production audit | PASS | 0 vulnerability |
| QA-007 | Landing/login browser | BLOCKED | server lokal tidak merespons |
| QA-008 | Login/logout/routing semua role | BLOCKED | browser + Supabase runtime |
| QA-009 | Signup klien/SMTP | BLOCKED | Confirm email/SMTP belum tersedia untuk UAT |
| QA-010 | Booking dan slot | BLOCKED | browser runtime/Turnstile |
| QA-011 | Booking → konfirmasi → check-in | BLOCKED | E2E timeout |
| QA-012 | Antrean/triase/state machine | BLOCKED | UI/RLS current-run belum diuji |
| QA-013 | Pasien/hewan/alergi | BLOCKED | E2E timeout |
| QA-014 | SOAP/diagnosis/tindakan | BLOCKED | domain lulus; UI live belum rerun |
| QA-015 | Resep/approval/dispense FIFO | BLOCKED | UI/DB live belum rerun |
| QA-016 | Farmasi | BLOCKED | E2E timeout |
| QA-017 | Invoice/pembayaran/void | BLOCKED | no real payment; E2E timeout |
| QA-018 | Struk 58/80/A5 | BLOCKED | browser print belum diuji |
| QA-019 | Portal/IDOR | BLOCKED | perlu sesi klien live |
| QA-020 | Vaksinasi/kartu A4 | BLOCKED | browser/fixture |
| QA-021 | Rawat inap | BLOCKED | browser/fixture |
| QA-022 | Grooming | BLOCKED | browser/fixture |
| QA-023 | Laporan/PDF | BLOCKED | browser/role fixture |
| QA-024 | Audit log | BLOCKED | browser/role fixture |
| QA-025 | Pengaturan | FAIL | masih memakai `DUMMY_*`, belum persistence |
| QA-026 | Pegawai/password | FAIL | dummy; password sementara dibuat di browser |
| QA-027 | Worker WhatsApp | BLOCKED | service-role/worker config tidak tersedia |
| QA-028 | Daily automation | BLOCKED | secret/scheduler tidak tersedia |
| QA-029 | Dynamic payment webhook | NOT TESTED | memang ditunda; QRIS statis/manual tersedia |
| QA-030 | Responsive desktop/tablet/mobile | BLOCKED | browser tidak start |
| QA-031 | Runtime/hydration/console | BLOCKED | browser tidak start |
| QA-032 | Network/performance runtime | BLOCKED | server lokal timeout |
| QA-033 | Backup/restore drill | BLOCKED | perlu project non-produksi/operator |

`PASS*` berarti lulus dengan warning non-blocking.

## Temuan dan reproduksi

### QA-F-001 — Runtime lokal tidak start/respond

- Severity: **High** untuk eksekusi QA; belum terbukti bug produksi.
- Reproduksi: jalankan `npm run dev`, buka `http://localhost:3000/masuk`, atau
  jalankan `npm run test:e2e`.
- Hasil: tidak ada response/report sampai timeout 120 dan 360 detik; output
  runner kosong.
- Root cause: belum dapat diidentifikasi karena proses tidak menghasilkan log.

### QA-F-002 — Pengaturan masih dummy

- Severity: **High** bila dianggap fitur produksi.
- `src/app/admin/pengaturan/page.tsx` mengimpor `DUMMY_PROFILE`,
  `DUMMY_SERVICES`, dan `DUMMY_TEMPLATES`; komponen memiliki TODO backend.
- Perubahan profil klinik, layanan/tarif, dan template WA belum terbukti tersimpan.

### QA-F-003 — Pegawai masih dummy dan password dibuat di browser

- Severity: **High/Critical** bila menu dipakai produksi.
- `src/app/admin/pegawai/page.tsx` memakai `DUMMY_STAFF`; komponen mencatat TODO
  server action dan password sementara dibuat di browser.
- CRUD pegawai, reset password, nonaktifkan staf, RLS, dan audit belum siap.

### QA-F-004 — Gate keamanan/operasional belum lengkap

- Severity: **High** untuk go-live.
- `docs/GO-LIVE-M4.3.md` masih mewajibkan leaked-password protection, SMTP,
  booking HMAC/trusted proxy, worker monitoring, backup/restore drill, UAT, dan SOP.
- `.env.local` pada sesi ini hanya menyediakan URL/key Supabase dan Turnstile;
  worker, HMAC, serta service-role configuration tidak dapat diverifikasi.

### QA-F-005 — Warning optimasi QRIS

- Severity: **Low**.
- ESLint warning pada `src/app/portal/tagihan/[invoiceId]/page.tsx:46`:
  directive tidak terpakai dan `<img>` berpotensi menurunkan LCP.

## Skenario negatif

Unit/domain tests mencakup validasi schema, role guard, status transition, slot
lewat/jam libur, konflik alergi, approval dosis, append-only, FIFO/expired stock,
overpayment, invoice consistency, laporan, rate limit, serta error provider.
Refresh saat submit, session expiry, koneksi putus, dan retry UI tetap BLOCKED.

## Rekomendasi prioritas

1. **P0:** investigasi startup Next dev dengan terminal interaktif dan log penuh;
   ulangi semua Playwright suite.
2. **P0:** jangan rilis menu Pegawai sebelum CRUD server-side, password reset aman,
   RLS, audit, dan test role tersedia.
3. **P1:** sambungkan Pengaturan ke database/server actions atau sembunyikan dari
   build produksi.
4. **P1:** penuhi leaked-password protection, SMTP, HMAC/trusted proxy, worker,
   alert dead-letter, backup restore drill, UAT dan SOP.
5. **P2:** ganti QRIS `<img>` dengan optimasi yang sesuai dan sinkronkan
   `docs/ALUR-APLIKASI.md` dengan fitur M2–M4.

## Kesimpulan gate

Gate belum lulus. Tidak ada bukti current-run untuk menyatakan workflow UI utama
berhasil, dan Pengaturan/Pegawai masih dummy. Fitur yang membutuhkan runtime,
kredensial, worker, atau dashboard eksternal ditandai BLOCKED, bukan PASS.
