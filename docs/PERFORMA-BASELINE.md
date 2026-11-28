# Baseline Performa (28 Nov 2026)

Diukur **sebelum** perbaikan apa pun, sesi langkah 2 `docs/RENCANA-BERIKUTNYA.md`.
Angka mentah: `docs/PERFORMA-BASELINE.json`; skrip `scripts/perf-baseline.mjs`
(Lighthouse + Playwright).

## Cara ukur

| Item | Nilai |
|---|---|
| Build | `npm run build` (Turbopack, cacheComponents) + `next start` di `localhost:3000` |
| Sesi | Login nyata: `admin@klinik.test` (staf) · `klien@klinik.test` (klien) |
| Lighthouse | 12.8.2, Chromium Playwright, **simulated throttling** bawaan, emulasi layar 390×844 (mobile) & 1440×900 (desktop), cookie sesi dikirim via `extraHeaders` |
| Playwright | Tanpa throttling (jarak lokal), `waitUntil: load` + `networkidle`, metrik dari Performance API |
| Data live | Setelah pembersihan M4.7: 4 staf, 1 pemilik, 2 hewan, 0 invoice — **beban data nyata jauh lebih ringan dari produksi nanti** |

Catatan:

- **INP tidak diukur di lab** (butuh interaksi nyata); TBT Lighthouse dipakai
  sebagai proksi. CLS terukur **0 di semua halaman/viewport**.
- TTFB Playwright (85–341 ms) = server lokal + query Supabase remote
  (ap-southeast-1). TTFB Lighthouse memakai simulasi throttling.
- Skor desktop lebih rendah dari mobile karena Lighthouse memakai target
  LCP berbeda per form factor — bandingkan dalam kelompok viewport yang sama.

## Hasil — Lighthouse (throttling simulasi)

| Halaman | Viewport | Skor | LCP (ms) | TBT (ms) | CLS | FCP (ms) | TTFB (ms) | Req | Byte |
|---|---|---|---|---|---|---|---|---|---|
| `/admin` | mobile | 0.86 | 3.223 | 318 | 0 | 1.102 | 167 | 22 | 322 KB |
| `/admin` | desktop | 0.67 | 3.596 | 266 | 0 | 1.228 | 98 | 44 | 367 KB |
| `/admin/antrean` | mobile | 0.83 | 3.674 | 308 | 0 | 1.100 | 99 | 24 | 360 KB |
| `/admin/antrean` | desktop | 0.64 | 3.754 | 282 | 0 | 1.244 | 88 | 45 | 403 KB |
| `/admin/laporan` | mobile | 0.84 | 3.428 | 345 | 0 | 1.120 | 102 | 22 | 434 KB |
| `/admin/laporan` | desktop | **0.63** | **3.895** | 291 | 0 | 1.241 | 96 | 46 | **483 KB** |
| `/admin/kasir` | mobile | 0.86 | 3.308 | 309 | 0 | 1.102 | 85 | 22 | 351 KB |
| `/admin/kasir` | desktop | 0.71 | 3.803 | **171** | 0 | 1.239 | 87 | 46 | 401 KB |
| `/portal` | mobile | 0.86 | 3.070 | 328 | 0 | 1.085 | 89 | 27 | 312 KB |
| `/portal` | desktop | 0.64 | 3.107 | 337 | 0 | 1.097 | 81 | 27 | 312 KB |

## Hasil — Playwright (tanpa throttling, sesi login)

| Halaman | Viewport | TTFB (ms) | FCP (ms) | LCP (ms) | CLS | Req | JS transfer | JS decoded | Total transfer |
|---|---|---|---|---|---|---|---|---|---|
| `/admin` | mobile | 100 | 876 | 876 | 0 | 20 | 170 KB | 549 KB | 293 KB |
| `/admin` | desktop | 190 | 1.004 | 1.004 | 0 | 42 | 170 KB | 549 KB | 322 KB |
| `/admin/antrean` | mobile | 168 | 1.196 | 1.196 | 0 | 22 | 204 KB | 668 KB | 328 KB |
| `/admin/antrean` | desktop | 177 | 1.200 | 1.200 | 0 | 43 | 204 KB | 668 KB | 356 KB |
| `/admin/laporan` | mobile | 177 | 1.312 | 1.312 | 0 | 19 | **286 KB** | **958 KB** | 406 KB |
| `/admin/laporan` | desktop | 230 | 1.396 | 1.396 | 0 | 43 | **286 KB** | **958 KB** | 437 KB |
| `/admin/kasir` | mobile | **341** | 1.488 | 1.488 | 0 | 19 | 203 KB | 666 KB | 323 KB |
| `/admin/kasir` | desktop | 179 | 1.212 | 1.212 | 0 | 43 | 203 KB | 666 KB | 355 KB |
| `/portal` | mobile | 105 | 1.288 | 1.288 | 0 | 25 | 149 KB | 490 KB | 281 KB |
| `/portal` | desktop | 87 | 1.364 | 1.364 | 0 | 25 | 149 KB | 490 KB | 281 KB |

## Bundle

Ukuran chunk terbesar (`.next/static/chunks`, total static 2,6 MB):
| KB | Chunk | Isi |
|---|---|---|
| 410 | `00ixzbb59q018.js` | **recharts** — hanya dipakai `/admin/laporan` |
| 262 | `1r9axy1e027pq.js` | Supabase client + Intl |
| 224 | `3iz8_hoapa1o_.js` | framer-motion (landing/animasi) |
| 162 | `0uq0z3sxfb6th.js` | vendor bersama |
| 110 / 106 | `0cz1d0mv5g_q7.js` / `17c_l3020-qc2.js` | app code |

- `/admin/laporan` paling berat: JS decoded **958 KB** vs 549 KB `/admin`
  — selisihnya hampir seluruhnya recharts yang diimpor eager
  (`src/app/admin/laporan/revenue-chart.tsx`).
- Request desktop (42–46) hampir dua kali mobile (19–25): prefetch/asset
  tambahan di viewport besar; bukan query data.
- CSS stabil ~20 KB transfer di semua halaman.

## Query & database

`pg_stat_statements` (akumulasi, termasuk sesi uji sebelumnya):

| Query | Calls | Total (ms) | Mean (ms) |
|---|---|---|---|
| `v_invoice_summary` via PostgREST | 469 | 10.294 | **21,9** |
| `v_visit_queue` via PostgREST | 985 | 5.568 | 5,7 |
| `booking_requests` via PostgREST | 548 | 3.492 | 6,4 |
| `v_patient_directory` via PostgREST | 599 | 3.437 | 5,7 |
| `v_expiring_batches` via PostgREST | 532 | 3.436 | 6,5 |
| `create_invoice_from_visit()` | 6 | 97 | 16,2 |
| `payments` (confirmed) via PostgREST | 494 | 2.066 | 4,2 |

- **Tidak ada query aplikasi yang lambat secara individual** (semua mean
  < 25 ms). `postgres_logs` Supabase tidak mencatat statement duration
  (hanya checkpoint), jadi tidak ada daftar "slow query" dari sisi server —
  `pg_stat_statements` adalah penggantinya.
- **Performance Advisor (live):**
  - 35 FK tanpa indeks (INFO) — paling relevan: `visits_pet_owner_fk`,
    `invoices_pet_id_fkey`, `vaccinations_visit_id_fkey`, `medical_records_supersedes_id_fkey`.
  - 31 tabel dengan **multiple permissive policies** (WARN) — setiap SELECT
    mengevaluasi >1 policy; dampaknya naik seiring jumlah baris/RLS.
  - 11 indeks tidak terpakai (termasuk 3 indeks trigram `pg_trgm`).
  - Sisa temuan lama: initplan RLS (M4.4 sudah diperbaiki sebagian).

## Temuan kunci

1. **CLS 0 semua halaman** — tidak ada pekerjaan layout.
2. **LCP 3,1–3,9 dtk (throttled) / 0,9–1,5 dtk (lokal)** — didominasi FCP
   server + render awal; belum ada gambar besar yang menghalangi.
3. **TBT 171–345 ms** — di ambang "perlu perbaikan" (>200 ms); blocker
   utama adalah JS awal yang sama untuk semua halaman admin.
4. **`/admin/laporan` terberat** (skor desktop 0,63, 483 KB, TBT tertinggi
   kedua) — kandidat pertama perbaikan.
5. **TTFB server 85–341 ms** dengan data hampir kosong — `getSession()`
   (3 request berurutan) + proxy auth akan memperbesar ini linear dengan
   latency Supabase; produksi dari sisi klien jauh lebih lambat dari localhost.
6. **Tidak ada query lambat terukur**, tapi beban RLS ganda + FK tanpa indeks
   adalah risiko saat data tumbuh.
7. **`/portal` gagal prerender stabil**: `next start` berkali-kali mencatat
   `unstable value Date.now()` dari session client Supabase saat render
   `/portal` dan `/portal/vaksin/[petId]` (sudah tercatat sebagai temuan
   #6 `AUDIT-UI-AREN.md`). Halaman tetap dilayani (200) tapi error ini
   mengotori log server dan menghapus peluang ISR; perbaikan: `connection()`
   atau `Date.now()` di client — jangan sentuh di langkah baseline ini.

## Usulan perbaikan (berurutan)

Diurutkan berdasar dampak terukur ÷ risiko. Urutan mengikuti
`docs/RENCANA-BERIKUTNYA.md` §2 dengan penyesuaian bukti:

| # | Perbaikan | Target terukur | Risiko |
|---|---|---|---|
| 1 | **`recharts` → `next/dynamic` + skeleton** di `revenue-chart.tsx` | Laporan: JS decoded 958 → ~550 KB; skor desktop 0,63 → ~0,75; TBT −50–100 ms | Rendah — hanya urutan muat |
| 2 | **`getSession()` di-`cache()` + gabung query staff/owner jadi satu** (`session.ts`) | TTFB semua halaman admin/portal; 3 request → 1 per render | Sedang — sentuh semua guard; wajib test role |
| 3 | **`proxy.ts` lewati Supabase Auth untuk path publik/aset** (`/`, `/booking`, `/masuk`, `_next`, gambar) | Navigasi publik + aset; mengurangi 1 roundtrip Auth per request | Sedang — jangan lewati `/admin`, `/portal` |
| 4 | **Font: buang Geist (menimpa `--font-sans`), sisakan Inter + Poppins; `display: swap`; preload hanya Inter** | FCP/LCP −100–200 ms; 4 keluarga (Geist, Inter, Poppins, Fredoka) → 3 | Rendah — cek visual landing/masuk (Fredoka) |
| 5 | **Dashboard `/admin`: bagian bawah → `loading.tsx`/Suspense, batasi kolom** | TTFB percaya diri saat data tumbuh (6 daftar saat ini) | Sedang — jangan patahkan E2E |
| 6 | **Impor `simple-icons` per ikon** di `brand-icon.tsx` (bukan barrel) | Landing + semua halaman yang memuat barrel | Rendah |
| 7 | **DB (migrasi, setelah benchmark ulang):** indeks FK kandidat (`visits (pet_id, owner_id)` sudah ada? verifikasi per FK), gabungkan policy permissive ganda menjadi satu policy `OR` | Persiapan data tumbuh; advisor WARN hilang | **Perlu konfirmasi** — migrasi + uji RLS penuh |

Setelah 1–6: ukur ulang dengan skrip yang sama, isi tabel before/after di
dokumen ini.

## Reproduksi

```bash
npm run build && npm run start          # terminal 1
node scripts/perf-baseline.mjs          # terminal 2 → docs/PERFORMA-BASELINE.json
```
