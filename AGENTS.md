<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Klinik Hewan — Panduan Agent

Sistem klinik hewan terpadu. Satu klinik (single tenant). Bahasa UI: Indonesia.
Bahasa kode/komentar: Indonesia untuk domain, Inggris untuk nama API.

## Perintah

```bash
npm run dev        # Next.js dev server
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run test       # vitest run
npm run check      # typecheck + lint + test (wajib hijau sebelum commit)
```

Supabase (butuh kredensial, belum tersedia):

```bash
supabase db reset  # terapkan migrations + seed
```

## Peta repo

```
src/app/(admin)/     dashboard staf
src/app/(portal)/    portal klien (mobile-first)
src/app/(public)/    landing + booking publik
src/app/api/         route handlers + webhook
src/lib/domain/      logika bisnis murni — tanpa I/O, selalu ada test
src/lib/providers/   adapter WA & pembayaran (jangan panggil vendor langsung)
src/lib/auth/        sesi, peran, audit
src/lib/db/          satu-satunya lapisan akses database
supabase/migrations/ SQL append-only
docs/adr/            keputusan arsitektur
docs/SPEC/           spesifikasi per fitur
```

## 4 aturan yang tidak bisa dilanggar

1. **Dosis adalah saran.** `calculated_dose` tidak pernah menjadi keputusan. Simpan
   `approved_dose` + `approved_by` (dokter atau admin, ADR 0009).
2. **Uang tidak pernah float.** Semua nominal integer rupiah (`bigint` di DB). Lewat
   `src/lib/domain/money.ts`.
3. **Stok hanya berubah lewat ledger.** Tidak ada `UPDATE ... SET stock`. Tulis ke
   `stock_movements`, hitung lewat `v_batch_remaining`.
4. **Rekam medis append-only.** Tidak ada hard delete. Koreksi = baris baru dengan
   `supersedes_id`.

## Konvensi wajib

- **Pasien adalah hewan, bukan pemilik.** Semua riwayat medis FK ke `pet_id`.
  Pemilik bisa punya banyak hewan.
- **Transisi status kunjungan** hanya lewat `canTransition` / `assertTransition` di
  `src/lib/domain/visit-status.ts`. Validasi di server, bukan hanya UI.
- **Provider adalah adapter.** Fitur memakai `getNotificationProvider()` /
  `getPaymentProvider()`. Menambah vendor = tambah file di
  `src/lib/providers/<jenis>/` + daftarkan di registry.
- **Pesan WA tidak dikirim inline.** Tulis ke `notification_outbox`; worker terpisah
  yang mengirim.
- **Setiap tabel baru wajib** `ENABLE ROW LEVEL SECURITY` + policy. Tabel tanpa RLS
  dianggap belum selesai.
- **Setiap aksi sensitif** (status kunjungan, rekam medis, resep, stok, pembayaran,
  harga, hak akses) menulis `audit_logs`.
- **Peran:** klien (portal, tabel `clients`) · resepsionis · dokter · paramedis · admin (peran `owner` dihapus di 0054).
  Dokter **dan admin** boleh menulis rekam medis, resep, dan menyetujui dosis;
  dispense tetap dokter/paramedis. Pengecualian aturan "hanya dokter" ini dikunci
  di ADR 0009.
- **Nomor WA khusus.** open-wa bukan API resmi; jangan broadcast massal.

## Gaya

- TypeScript strict. Jangan memakai `any`; gunakan `unknown` atau tipe eksplisit.
- **Tanpa komentar di kode.** Jangan menulis komentar; satu-satunya pengecualian
  adalah direktif tool (`eslint-disable`, `@ts-ignore`, `/// <reference>`).
  Ditegakkan oleh rule ESLint `lokal/no-comments`.
- Komponen server secara default; `"use client"` hanya untuk interaktivitas.
- Nama tabel & kolom `snake_case`, tipe & fungsi `camelCase`.
- Uang: `bigint` + `tabular-nums`. Tanggal: `timestamptz` (UTC) di DB, tampil di
  zona `Asia/Jakarta`.
- Tailwind v4: token di `src/app/globals.css` (`@theme inline`), bukan config JS.
- Font: Poppins untuk heading/KPI, Inter untuk body, tabel, dan angka.
- Animasi maksimal satu per halaman; hormati `prefers-reduced-motion`.
- Aceternity hanya untuk landing publik, maksimal 3 komponen.

## Gotcha

- **Next.js 16.4.6** berbeda dari training data. Baca `node_modules/next/dist/docs/`
  sebelum menulis fitur. Scaffold mengaktifkan `cacheComponents` dan
  `partialPrefetching`.
- Folder proyek mengandung spasi (`Klinik Hewan`) — selalu kutip path di shell.
- `@types/node` dipin ke `^22`; vitest 5 menolak `^20`.
- `vitest.config.mts` (bukan `.ts`) untuk menghindari peringatan ESM/CJS.
- Docker/Postgres tidak tersedia lokal. Migrasi divalidasi dengan parser SQL, lalu
  diterapkan ke Supabase lewat MCP (`apply_migration`).
- **Project Supabase tidak memberi GRANT otomatis.** Tabel baru perlu `GRANT` ke
  `authenticated`/`service_role` (lihat `supabase/migrations/0010_grants.sql`);
  tanpa itu query gagal `permission denied` walau RLS sudah benar.
- **Seed user auth wajib mengisi** `confirmation_token`, `recovery_token`,
  `email_change_token_new`, `email_change` dengan `''`. NULL membuat login gagal
  dengan `Database error querying schema`.
- `apply_migration` MCP memakai timestamp per detik — beri jeda ~1,3 detik antar
  panggilan agar tidak bentrok di `schema_migrations_pkey`.
- `notification_outbox` sengaja tanpa policy UPDATE; hanya worker (`service_role`)
  yang mengubah status.
- Signup klien mandiri bergantung pada konfirmasi email Supabase. SMTP bawaan
  cepat kena `email rate limit exceeded`; untuk daftar → langsung masuk portal,
  matikan **Confirm email** di dashboard atau pasang SMTP sendiri.
- Status milestone dan catatan sesi ada di `PROGRESS.md` — baca dulu, update terakhir.

## Serah terima antar sesi

Di akhir setiap milestone, tampilkan **prompt lanjutan** yang bisa ditempel ke sesi
baru: status terakhir, migrasi terpasang, file kunci, tugas berikutnya, dan
perintah verifikasi. Ringkasan status tetap di `PROGRESS.md`; prompt tidak perlu
disimpan sebagai file.

## Definisi selesai (per tugas)

`npm run check` hijau · RLS aktif untuk tabel baru · audit log untuk aksi sensitif ·
test mencakup jalur gagal · diff ≤ ~400 baris · `PROGRESS.md` diperbarui.
