# Klinik Hewan — Sistem Terpadu

Sistem manajemen klinik hewan: booking, antrean, rekam medis SOAP, resep,
farmasi, kasir, vaksinasi, rawat inap, dan pengingat WhatsApp.

Dibangun dengan Next.js 16 (App Router) + TypeScript + Supabase.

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
| `npm run validate:sql` | Validasi sintaks migrasi dengan parser PostgreSQL |
| `npm run check` | Semua di atas, wajib hijau sebelum commit |

## Database

Migrasi ada di `supabase/migrations/`, data awal di `supabase/seed.sql`.

```bash
supabase db reset   # butuh Supabase CLI + Docker
```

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

## Prinsip yang tidak boleh dilanggar

1. Dosis adalah saran; dokter wajib menyetujui.
2. Uang selalu integer rupiah.
3. Stok hanya berubah lewat ledger.
4. Rekam medis append-only.
