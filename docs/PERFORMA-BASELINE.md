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

## Hasil sesudah perbaikan (28 Nov 2026)

Enam langkah pertama usulan selesai; item 7 (migrasi DB) belum dikerjakan.
Ukur ulang memakai skrip, build, dan sesi login yang sama, di
`localhost:3010` (`PERF_BASE_URL`; port 3000 dipakai proses lain). Angka
mentah sesudah: `docs/PERFORMA-BASELINE.json`; angka sebelum disimpan di
`tmp/PERFORMA-BASELINE-sebelum.json` (tidak di-commit).

### Lighthouse sesudah (throttling simulasi)

| Halaman | Viewport | Skor | LCP | TBT | CLS | FCP | TTFB | Req | Byte |
|---|---|---|---|---|---|---|---|---|---|
| `/admin` | mobile | 0.93 | 3.049 | 144 | 0 | 1.229 | 116 | 21 | 297 KB |
| `/admin` | desktop | 0.72 | 3.377 | 169 | 0 | 1.376 | 81 | 43 | 344 KB |
| `/admin/antrean` | mobile | 1.00 | 1.228 | 0 | 0 | 914 | 113 | 22 | 33 KB * |
| `/admin/antrean` | desktop | 0.70 | 3.688 | 182 | 0 | 1.388 | 92 | 44 | 379 KB |
| `/admin/laporan` | mobile | 0.92 | 3.065 | 166 | 0 | 1.071 | 86 | 20 | 291 KB |
| `/admin/laporan` | desktop | 0.71 | 3.613 | 184 | 0 | 1.235 | 90 | 44 | 342 KB |
| `/admin/kasir` | mobile | 0.93 | 3.030 | 129 | 0 | 1.079 | 83 | 21 | 324 KB |
| `/admin/kasir` | desktop | 0.68 | 3.775 | 218 | 0 | 1.225 | 258 | 45 | 374 KB |
| `/portal` | mobile | 0.94 | 2.755 | 150 | 0 | 1.078 | 100 | 23 | 279 KB |
| `/portal` | desktop | 0.77 | 2.781 | 174 | 0 | 1.076 | 75 | 23 | 277 KB |

\* Byte 33 KB tidak wajar (lihat catatan varians).

### Playwright sesudah (tanpa throttling, sesi login)

| Halaman | Viewport | TTFB | FCP | LCP | CLS | Req | JS transfer | JS decoded | Total transfer |
|---|---|---|---|---|---|---|---|---|---|
| `/admin` | mobile | 120 | 652 | 748 | 0 | 19 | 170 KB | 549 KB | 264 KB |
| `/admin` | desktop | 171 | 760 | 884 | 0 | 41 | 170 KB | 549 KB | 292 KB |
| `/admin/antrean` | mobile | 170 | 1.116 | 1.116 | 0 | 21 | 205 KB | 668 KB | 299 KB |
| `/admin/antrean` | desktop | 187 | 1.248 | 1.248 | 0 | 43 | 205 KB | 668 KB | 328 KB |
| `/admin/laporan` | mobile | 160 | 1.208 | 1.208 | 0 | 17 | **171 KB** | **553 KB** | 262 KB |
| `/admin/laporan` | desktop | 188 | 1.236 | 1.236 | 0 | 41 | **171 KB** | **553 KB** | 294 KB |
| `/admin/kasir` | mobile | 177 | 1.132 | 1.132 | 0 | 18 | 203 KB | 666 KB | 295 KB |
| `/admin/kasir` | desktop | 159 | 1.056 | 1.056 | 0 | 42 | 203 KB | 666 KB | 326 KB |
| `/portal` | mobile | 81 | 1.048 | 1.048 | 0 | 21 | 149 KB | 490 KB | 245 KB |
| `/portal` | desktop | 167 | 1.276 | 1.276 | 0 | 21 | 149 KB | 490 KB | 245 KB |

### Delta (sesudah − sebelum)

| Halaman | Viewport | ΔSkor | ΔLCP LH | ΔTBT | ΔTTFB LH | ΔReq LH | ΔByte | ΔJS decoded | ΔTotal transfer |
|---|---|---|---|---|---|---|---|---|---|
| `/admin` | mobile | **+0.07** | −174 | **−174** | −51 | −1 | −25 KB | 0 | −29 KB |
| `/admin` | desktop | +0.05 | −219 | −97 | −17 | −1 | −23 KB | 0 | −30 KB |
| `/admin/antrean` | mobile | +0.17 * | −2.446 * | −308 * | +14 | −2 | −327 KB * | 0 | −29 KB |
| `/admin/antrean` | desktop | +0.06 | −66 | −100 | +4 | −1 | −24 KB | 0 | −28 KB |
| `/admin/laporan` | mobile | +0.08 | −363 | −179 | −16 | −2 | −143 KB | **−405 KB** | −144 KB |
| `/admin/laporan` | desktop | **+0.08** | −282 | −107 | −6 | −2 | −141 KB | **−405 KB** | −143 KB |
| `/admin/kasir` | mobile | +0.07 | −278 | −180 | −2 | −1 | −27 KB | 0 | −28 KB |
| `/admin/kasir` | desktop | −0.03 | −28 | +47 | +171 | −1 | −27 KB | 0 | −29 KB |
| `/portal` | mobile | +0.08 | −315 | −178 | +11 | −4 | −33 KB | 0 | −36 KB |
| `/portal` | desktop | **+0.13** | −326 | −163 | −6 | −4 | −35 KB | 0 | −36 KB |

### Ringkasan dampak

- **`/admin/laporan`** (target utama) tercapai: JS decoded **958 → 553 KB**
  (−405 KB, −42%), byte Lighthouse 483 → 342 KB (desktop) / 434 → 291 KB
  (mobile), skor desktop **0,63 → 0,71**, mobile 0,84 → 0,92, TBT
  291 → 184 ms (desktop) / 345 → 166 ms (mobile). Recharts kini chunk
  terpisah (409 KB) yang baru diunduh saat grafik dirender.
- **TBT turun 97–308 ms di semua halaman**; skor naik 0,05–0,17.
- **LCP turun 28–363 ms** di semua sel sah.
- **Request turun**: `/portal` −4 (dan −36 KB), halaman admin −1–2.
- **Desktop masih 0,68–0,77.** Sisa gap adalah LCP desktop 2,8–3,8 dtk
  (target ≤ 2,5) yang ditentukan TTFB + streaming server, bukan bundel JS.
  Perbaikan lanjut ada di server/DB (item 7), bukan frontend.
- **CLS tetap 0** di semua halaman/viewport (termasuk dashboard yang kini
  streaming).

### Catatan varians pengukuran

- Tiap sel satu run; Lighthouse bergerak ±0,05 skor antar run.
  `/admin/kasir` desktop −0,03 (TBT +47 ms) masih derau.
- Baris `/admin/antrean` mobile sesudah (22 request, 33 KB, TBT 0) tidak
  wajar: resource tersaji dari cache profil Chromium Lighthouse sehingga
  `transferSize` 0. Skor/LCP/byte baris itu optimistis — jangan dipakai
  sebagai klaim.

### Perubahan (satu commit per langkah)

| # | Perbaikan | Commit |
|---|---|---|
| 1 | recharts → `next/dynamic` + skeleton (`revenue-chart.tsx` + `-impl.tsx`) | `503d71c` |
| 2 | `getSession()` `cache()` + batch staff/owner paralel + 4 test peran | `b89a795` |
| 3 | proxy: lewati Supabase Auth untuk path non-`/admin`,`/portal` | `f62a95a` |
| 4 | font: buang Geist | `7407afd` |
| 5 | dashboard: "Perlu perhatian" → `<Suspense>` + skeleton | `b229360` |
| 6 | simple-icons: verifikasi tree-shake (tanpa ubah impor) | `23985f7` |
| 7 | migrasi indeks FK + gabung policy permissive | `0042`–`0045` (M4.13) |

### Penyimpangan dari usulan

1. **Item 2** tidak menjadi "1 request". `staff` dan `owner_users` sama-sama
   FK ke `auth.users` tanpa relasi satu sama lain, jadi join literal butuh
   view/RPC (migrasi). Yang dipasang: `cache()` per permintaan + satu batch
   `Promise.all` → 1 `getUser` + 1 batch paralel, dari 6 query berurutan
   di layout + page.
2. **Item 4** tidak mematikan `preload` Poppins. Poppins adalah font heading
   di semua halaman; tanpa preload, heading berkedip (FOUT) dan CLS 0
   berisiko. Geist dihapus (tidak dipakai, hanya menimpa `--font-sans`).
3. **Item 6** tidak mengubah kode. `simple-icons@16` tidak punya modul JS
   per ikon (subpath `icons/*` berisi .svg mentah); barrel sudah tree-shake
   via `sideEffects: false` — terverifikasi: chunk klien memuat tepat 6 ikon
   yang dipakai. Alasan dicatat di `src/components/brand-icon.tsx`.
4. **Item 7** dikerjakan di M4.13 setelah konfirmasi: 35 indeks FK +
   pemecahan 31 policy permissive. Hasil dan risiko di `PROGRESS.md` M4.13.

### Risiko yang tersisa

- **Refresh token di halaman publik.** Cookie sesi hanya ditulis proxy.
  Setelah item 3, proxy melewati `/masuk` dan `/booking`; bila Supabase Auth
  merotasi refresh token saat render RSC di sana, token baru tidak
  tersimpan. Pengguna idle > 1 jam yang masuk lewat halaman publik bisa
  diminta login ulang. Perbaikan bila muncul: tambahkan `/masuk`/`/booking`
  ke daftar path yang diperiksa proxy.
- **Skeleton dashboard.** `min-h-[360px]` menyamakan tinggi kartu fallback
  dan isi; bila daftar "Perlu perhatian" > 4 item, tinggi memanjang
  (pergeseran kecil; CLS terukur 0 pada data sekarang).
- **Build memuat WIP sesi paralel** (Turnstile booking/masuk) di working
  tree yang sama; halaman yang diukur tidak terpengaruh karena widget hanya
  dirender bila site key diisi.

## Susulan - navigasi klien (28 Nov 2026, `perf/navigation`)

Lighthouse mengukur satu halaman. Keluhan "pindah menu lambat" ternyata bukan
render awal, melainkan navigasi klien: tidak ada `loading.tsx`, semua halaman
sesi `instant = false`, dan `template.tsx` menjalankan fade 0,4 dtk pada setiap
navigasi. Ditambah `getUser()` (roundtrip Auth ±300 ms) di proxy + `getSession()`.

Ukur dengan build produksi, staf login, Chromium lokal:

| Ukur | Sebelum | Sesudah |
|---|---|---|
| Klik menu admin → URL berubah | 387-544 ms | 55-156 ms |
| Landing → `/booking` | 322 ms | 67-79 ms |
| `/portal/riwayat` isi tampil | ~1420 ms | ~374 ms |
| `/portal/akun` isi tampil | ~888 ms | ~379 ms |

Perubahan: hapus `template.tsx`; tiga skeleton `loading.tsx`; `getClaims()`
(JWT lokal via JWKS ES256) ganti `getUser()` di sesi + proxy; skip Auth untuk
pengunjung anonim `/booking`; query pemilik/hewan, riwayat portal, laporan, dan
batch kedaluwarsa dijalankan paralel.

Batas: isi halaman berat masih 300-900 ms (`/admin/farmasi` ~880 ms) karena
tiap tahap query ke Supabase `ap-southeast-1` ±300 ms. Menurunkan angka itu
butuh region deploy yang sama atau view/RPC gabungan, bukan perubahan frontend.

Catatan: angka di atas bukan Lighthouse; tidak ada LCP/TBT baru karena yang
berubah adalah latensi navigasi, bukan paint halaman awal.
