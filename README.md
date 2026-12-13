# Klinik Hewan 

> Proyek kolaborasi **Muhammad Ikhwan Maulana** dan **Muhammad Ilham** ([@poor-aren](https://github.com/poor-aren)).
> Demo: <https://www.ilhamaren.web.id>
> Dokumen blueprint komersial pihak ketiga tidak disertakan di repo ini.

Sistem manajemen klinik hewan single-tenant dengan UI berbahasa Indonesia. Aplikasi mencakup booking publik, antrean dan triase, rekam medis SOAP, resep dan farmasi, kasir, vaksinasi, rawat inap, grooming, portal klien, laporan, serta notifikasi WhatsApp melalui worker terpisah. 

## Fitur utama

- Booking publik dan jadwal dokter.
- Antrean, check-in, triase, transisi status kunjungan, dan jalur darurat.
- Direktori klien/hewan, alergi, kondisi kronis, dan portal klien.
- Rekam medis append-only, diagnosis, tindakan, resep dengan persetujuan dosis dokter, dan dispense FIFO.
- Invoice, pembayaran, struk 58/80/A5, laporan pendapatan, dan PDF.
- Vaksinasi, rawat inap, grooming, pengaturan klinik, manajemen pegawai, audit log, dan pengingat.
- Adapter WhatsApp (`mock`/`openwa`) dan pembayaran (`manual`/`qris-static`, provider lain memerlukan konfigurasi lanjutan).

## Tech stack

Next.js 16.4.6 App Router, React 19, TypeScript strict, Tailwind CSS v4, Supabase Auth/Postgres/RLS, Zod, Vitest, Playwright, dan ESLint. Build memakai Turbopack melalui konfigurasi Next.js.

## Struktur repository

```text
src/app/              Route UI, Server Actions, dan Route Handlers
src/components/       Komponen UI bersama
src/lib/domain/       Aturan bisnis murni dan unit test
src/lib/db/           Satu-satunya lapisan akses database
src/lib/auth/         Sesi, role, dan audit
src/lib/providers/    Adapter notifikasi dan pembayaran
src/lib/notifications/ Outbox dan kontrak notifikasi
scripts/              Worker dan utilitas validasi/performa
tests/e2e/             Test browser Playwright
supabase/migrations/  Migrasi append-only, RLS, view, dan grant
supabase/seed.sql      Data awal development
docs/adr/              Keputusan arsitektur
docs/SPEC/             Spesifikasi fitur
docs/archive/          Laporan historis yang dipertahankan sebagai arsip
wa-worker/             Worker WhatsApp terpisah
```

Route utama berada di `/`, `/booking`, `/masuk`, `/portal`, `/admin`, dan `/api`. Route admin dan portal memakai guard sesi server; akses data tetap dibatasi RLS.

## Instalasi dan environment

Gunakan Node.js yang kompatibel dengan Next.js 16 dan npm.

```bash
npm install
Copy-Item .env.example .env.local
```

Isi `.env.local` sesuai environment. Nama variable yang dipakai aplikasi adalah:

| Variable | Kegunaan |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable/anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret server-only untuk worker/operasi admin tertentu |
| `BOOKING_RATE_LIMIT_HMAC_SECRET` | Secret server-only untuk rate limit booking |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Turnstile booking publik |
| `WA_PROVIDER` | `mock` atau `openwa` |
| `WA_WORKER_URL` / `WA_WORKER_TOKEN` / `WA_WORKER_ID` | Konfigurasi worker WhatsApp |
| `OUTBOX_LIMIT` | Ukuran batch worker notifikasi |
| `PAYMENT_PROVIDER` | `manual` atau `qris-static` |
| `QRIS_IMAGE_URL` | URL gambar QRIS statis |
| `E2E_BASE_URL` | URL server untuk test E2E eksternal |
| `PERF_BASE_URL` / `CHROME_PATH` | Override utilitas baseline performa |

Jangan commit `.env.local`, service-role key, token worker, atau secret produksi. `.env.example` adalah referensi tanpa secret. Tanpa kredensial Supabase, sebagian UI dapat dibuka dalam mode demo, tetapi alur autentikasi dan database tidak dapat diverifikasi.

## Menjalankan aplikasi

```bash
npm run dev
npm run build
npm start
```

Perintah repository:

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server development |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan build produksi |
| `npm run typecheck` | Next type generation dan TypeScript check |
| `npm run lint` | ESLint |
| `npm run test` | Unit/domain test Vitest |
| `npm run test:e2e` | Test browser Playwright |
| `npm run validate:sql` | Validasi migrasi dan seed dengan parser PostgreSQL |
| `npm run check` | Typecheck, lint, test, dan validasi SQL |
| `npm run worker:notifications` | Consumer `notification_outbox` |
| `npm run automation:daily` | Enqueue otomasi harian |

## Supabase dan database

Migrasi berada di `supabase/migrations/` dan bersifat append-only. Seed development berada di `supabase/seed.sql`.

```bash
supabase db reset
```

Perintah reset memerlukan Supabase CLI dan Docker. Untuk database remote, terapkan migrasi melalui workflow Supabase yang digunakan tim; jangan reset atau menjalankan operasi destructive di produksi. Setiap tabel baru wajib memiliki RLS, policy, dan grant yang sesuai.

Aturan domain penting:

1. Dosis yang dihitung hanya saran; dokter harus menyimpan persetujuan dosis.
2. Nominal uang adalah integer rupiah, bukan float.
3. Stok berubah melalui `stock_movements` dan ledger, bukan update stok langsung.
4. Rekam medis append-only; koreksi memakai baris baru dengan `supersedes_id`.
5. Pesan WhatsApp masuk ke `notification_outbox`; pengiriman dilakukan worker.
6. Aksi sensitif menulis `audit_logs` dan otorisasi divalidasi di server/RLS.

## Testing dan validasi

Sebelum perubahan dianggap selesai, jalankan:

```bash
npm run check
npm run build
```

Test E2E memakai Supabase dan konfigurasi `.env.local`; jalankan hanya dengan data/fixture yang aman. Untuk suite browser lengkap:

```bash
npm run test:e2e
```

## Deployment dan operasi

Build dapat dijalankan pada platform yang mendukung Next.js 16. `vercel.json` memakai region `sin1` (Singapura / `ap-southeast-1`) agar dekat dengan Supabase. Untuk deployment, set environment variables server dan public sesuai tabel di atas, lalu jalankan `npm run build` pada pipeline deployment. Worker WhatsApp dan otomasi harian dijalankan terpisah dari web app dan memerlukan monitoring, retry/dead-letter alert, serta koordinasi satu consumer.

Sebelum go-live, ikuti checklist [`docs/GO-LIVE-M4.3.md`](docs/GO-LIVE-M4.3.md), terutama leaked-password protection, SMTP/email confirmation, secret rate-limit, trusted proxy, backup/restore drill, UAT semua role, monitoring worker/cron, dan SOP operasional.

## Dokumentasi

- [`AGENTS.md`](AGENTS.md) — aturan domain dan workflow repository.
- [`PROGRESS.md`](PROGRESS.md) — status milestone dan catatan verifikasi.
- [`docs/ALUR-FITUR.md`](docs/ALUR-FITUR.md) — alur fitur untuk pengguna.
- [`docs/GO-LIVE-M4.3.md`](docs/GO-LIVE-M4.3.md) — gate go-live, monitoring, backup/restore, recovery.
- [`docs/UAT-GO-LIVE.md`](docs/UAT-GO-LIVE.md) — skrip UAT lengkap per peran.
- [`docs/SOP-OPERASIONAL.md`](docs/SOP-OPERASIONAL.md) — SOP kasir, stok, rekam medis, alert, dan DR.
- [`docs/adr/`](docs/adr/) — keputusan arsitektur.
- [`docs/SPEC/`](docs/SPEC/) — spesifikasi fitur.
- [`docs/archive/`](docs/archive/) — dokumentasi historis, bukan instruksi terkini.

## Kontributor

- **Muhammad Ikhwan Maulana** ([@Siraasaka](https://github.com/Siraasaka)) - arsitektur, implementasi, test, dokumentasi.
- **Muhammad Ilham** ([@poor-aren](https://github.com/poor-aren)) - sebagian besar penyempurnaan UI/UX, kontribusi kode, dan deployment demo.

## Lisensi

Kode aplikasi dirilis untuk keperluan portofolio. Blueprint sistem yang menjadi acuan adalah produk komersial pihak ketiga dan tidak termasuk dalam repo ini.
