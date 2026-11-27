# Klinik Hewan — Sistem Terpadu

Sistem manajemen klinik hewan single-tenant: booking publik, antrean, rekam
medis SOAP, resep, farmasi, kasir, vaksinasi, rawat inap, grooming, portal klien,
laporan pendapatan, dan pengingat WhatsApp melalui worker terpisah.

Dibangun dengan Next.js 16.4.6 (App Router), React 19, TypeScript strict,
Supabase Auth/Postgres/RLS, Tailwind CSS v4, Vitest, dan Playwright.

**Status:** aktif dikembangkan. Lihat [`PROGRESS.md`](PROGRESS.md) untuk status
milestone dan [`docs/GO-LIVE-M4.3.md`](docs/GO-LIVE-M4.3.md) untuk checklist
hardening serta kesiapan produksi.

## Menjalankan

```bash
npm install
cp .env.example .env.local   # isi kredensial Supabase
npm run dev
```

Tanpa kredensial Supabase, aplikasi tetap bisa dibuka dalam **mode demo**:
navigasi, layout, dan data contoh berjalan; login dinonaktifkan.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run build` | Build produksi |
| `npm run typecheck` | Cek tipe |
| `npm run lint` | ESLint |
| `npm run test` | Unit test (Vitest) |
| `npm run test:e2e` | Test browser Playwright |
| `npm run validate:sql` | Validasi sintaks migrasi dengan parser PostgreSQL |
| `npm run check` | Semua di atas, wajib hijau sebelum commit |
| `npm run worker:notifications` | Menjalankan consumer `notification_outbox` |
| `npm run automation:daily` | Menjalankan enqueue otomasi harian |

## Database

Migrasi ada di `supabase/migrations/`, data awal di `supabase/seed.sql`.

```bash
supabase db reset   # butuh Supabase CLI + Docker
```

Migrasi bersifat append-only. Setiap tabel baru wajib memiliki RLS, policy, dan
grant yang sesuai. Untuk project remote, jalankan advisor Supabase setelah
perubahan fungsi, view, policy, atau schema. Jangan menjalankan operasi
destructive di database produksi.

### Environment variable

| Variable | Keterangan |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable/anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Rahasia; hanya untuk worker/cron server |
| `WA_PROVIDER` | `mock` atau `openwa`, default `mock` |
| `WA_WORKER_URL` / `WA_WORKER_TOKEN` | Endpoint dan token worker WhatsApp |
| `WA_WORKER_ID` / `OUTBOX_LIMIT` | Identitas dan ukuran batch worker |
| `PAYMENT_PROVIDER` | `manual` atau `qris-static` |
| `QRIS_IMAGE_URL` | URL gambar QRIS statis klinik |

Salin `.env.example` sebagai titik awal. Jangan commit `.env.local`, service role
key, token WhatsApp, atau kredensial produksi.

Akun seed (dev only, kata sandi `Klinik123!`):

| Peran | Email |
|---|---|
| Owner | owner@klinik.test |
| Admin | admin@klinik.test |
| Dokter | dokter@klinik.test |
| Resepsionis | resepsi@klinik.test |
| Paramedis | paramedis@klinik.test |
| Klien | klien@klinik.test |

## Peta singkat

```
src/app/(public)/     landing
src/app/admin/        dashboard staf
src/app/portal/       portal klien
src/app/masuk/        login
src/lib/domain/       logika bisnis murni + test
src/lib/providers/    adapter WhatsApp & pembayaran
src/lib/notifications/outbox + worker contract
supabase/migrations/  skema, RLS, view
docs/adr/             keputusan arsitektur
docs/reference/       catatan referensi (OpenVPM)
```

Baca `AGENTS.md` untuk konvensi kerja dan `PROGRESS.md` untuk status milestone.

## Role dan akses

| Peran | Akses utama |
|---|---|
| Owner/Admin | Operasional, laporan, pengaturan, dan audit |
| Resepsionis | Booking, pasien, antrean, invoice, dan pembayaran |
| Dokter | Triase, pemeriksaan, rekam medis, diagnosis, resep, dan persetujuan dosis |
| Paramedis | Triase, tindakan, farmasi, dispense, dan rawat inap klinis |
| Klien | Data hewan dan tagihan miliknya sendiri melalui portal |

Otorisasi divalidasi di server melalui sesi, role staf aktif, Server Action, dan
RLS database. UI atau `user_metadata` tidak menjadi sumber keputusan otorisasi.

## Arsitektur singkat

```text
UI / form
  → Server Action atau Route Handler
  → guard sesi + role + validasi Zod
  → domain murni
  → src/lib/db
  → Supabase Postgres + RLS
  → audit_logs / notification_outbox
```

Worker notifikasi dijalankan terpisah dari aplikasi web. Pesan WhatsApp masuk ke
`notification_outbox`, diproses dengan retry, dan dipindahkan ke dead-letter
setelah percobaan habis. Otomasi harian memakai idempotency key dan tanggal
`Asia/Jakarta`.

## Prinsip yang tidak boleh dilanggar

1. Dosis adalah saran; dokter wajib menyetujui.
2. Uang selalu integer rupiah.
3. Stok hanya berubah lewat ledger.
4. Rekam medis append-only.

5. Transisi kunjungan hanya lewat `canTransition`/`assertTransition` di server.
6. Pesan WhatsApp tidak dikirim inline dari Server Action.
7. Aksi sensitif menulis audit log: pembayaran, stok, rekam medis, resep, status
   kunjungan, hak akses, dan ekspor laporan.

## Kesiapan produksi

Sebelum go-live, selesaikan checklist di
[`docs/GO-LIVE-M4.3.md`](docs/GO-LIVE-M4.3.md), terutama leaked-password
protection, SMTP dan email confirmation, rate limit booking publik, backup dan
restore drill, monitoring worker/cron, UAT seluruh role, SOP operasional, serta
rencana rollback.

## Dokumentasi lanjutan

- [`AGENTS.md`](AGENTS.md) — aturan kerja dan batasan domain repository
- [`PROGRESS.md`](PROGRESS.md) — status milestone dan hasil verifikasi
- [`docs/ALUR-APLIKASI.md`](docs/ALUR-APLIKASI.md) — peta alur aplikasi lengkap
- [`docs/GO-LIVE-M4.3.md`](docs/GO-LIVE-M4.3.md) — hardening dan recovery
- [`docs/adr/`](docs/adr/) — keputusan arsitektur
- [`docs/reference/openvpm-notes.md`](docs/reference/openvpm-notes.md) — catatan referensi OpenVPM
