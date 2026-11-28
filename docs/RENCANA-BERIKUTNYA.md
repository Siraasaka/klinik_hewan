# Rencana Lanjutan

Setelah redesign antrean (M4.8), urutan pekerjaan yang disetujui. Setiap langkah
ditutup dengan `npm run check` hijau dan update `PROGRESS.md`.

## 1. Audit keamanan (OWASP) → `docs/AUDIT-KEAMANAN.md`

Bukti yang sudah dikumpulkan, tinggal diformalkan dan diperbaiki:

| Temuan | Tindakan |
|---|---|
| `next.config.ts` belum memasang security header (CSP, X-Frame-Options, HSTS, nosniff, Referrer-Policy, Permissions-Policy) | Tambah `headers()`; CSP mulai `Report-Only`, lalu enforce setelah bersih |
| `shadcn` ada di `dependencies`; 4 advisory moderat lewat `ts-morph`/`minimatch` | Pindah ke `devDependencies`, `npm audit` ulang |
| Dua implementasi `cn` (paket `cn` vs `src/lib/utils.ts`), 15 komponen `ui/*` impor `"cn"` | Satukan ke `src/lib/utils.ts`, lepas paket |
| Upload foto profil menerima SVG (`profil-form.tsx`) | Batasi ke JPEG/PNG/WebP + validasi ukuran, atau sanitasi SVG |
| `.env.local` hanya variabel `NEXT_PUBLIC_*`; `.env*` di-gitignore; service role tidak ada di klien | Verifikasi grep + catat sebagai kontrol |
| `dangerouslySetInnerHTML` di landing hanya konten statis | Catat sebagai aman, beri komentar why |
| `landingPath` sudah mencegah open redirect | Catat |
| Server Action = POST + origin check Next; tidak ada mutasi lewat GET | Verifikasi tiap route |
| Booking punya rate limit; webhook provider perlu cek signature/idempotensi | Audit `src/lib/providers`, `src/app/api/webhook` |
| Akses per-ID (invoice, visit, pet) | Cek `requireStaff`/RLS di route dinamis; uji IDOR lintas pemilik |

Keluaran: laporan berperingkat (Kritis/Tinggi/Sedang/Rendah), file+niat perbaikan,
bukti before/after (`npm audit`, `curl -I`, test baru), dan commit terpisah per
temuan. Laporan ditulis ke `docs/`, bukan hanya chat.

## 2. Baseline performa

Ukur sebelum mengubah apa pun (Lighthouse + metrik Playwright):

- Halaman: `/admin`, `/admin/antrean`, `/admin/laporan`, `/admin/kasir`, `/portal`.
- Metrik: LCP, INP/TBT, CLS, jumlah request, ukuran JS, waktu server (TTFB).

Target perbaikan yang sudah teridentifikasi:

1. **`getSession()` dipanggil dua kali per navigasi** dan berisi 3 request
   berurutan tanpa `cache()` → bungkus `cache()` + satu query join.
2. **`proxy.ts` memanggil Supabase Auth di setiap request**, termasuk halaman
   publik → lewati pemeriksaan untuk path publik/aset.
3. **Tiga keluarga font** (Geist, Inter, Poppins) dan Geist menimpa Inter →
   buang yang tidak dipakai, `display: swap`, preload hanya yang kritis.
4. **Dashboard mengambil 6 daftar sekaligus** → pindahkan bagian bawah ke
   Suspense/`loading.tsx` atau batasi kolom.
5. **recharts diimpor eager di laporan** → `next/dynamic` + skeleton.
6. **Barrel import `simple-icons`** di landing → impor per ikon.

Keluaran: tabel before/after per halaman, tanpa regresi visual/perilaku,
`npm run check` hijau, catatan risiko di `PROGRESS.md`.

## 3. Onboarding tour (staf + klien)

Tanpa dependensi baru: overlay + spotlight + kartu langkah.

- **Staf, 5 langkah**: menu per peran → panel pasien aktif di antrean → triase /
  check-in → kasir → bantuan/portal. Simpan status di `localStorage` per user,
  tombol "Lewati" dan "Ulangi tur" di menu bantuan.
- **Klien, fase 2**: beranda portal → daftar hewan → booking → tagihan.
- Hormati `prefers-reduced-motion`; jangan tampilkan saat mode demo; tambah
  atribut `data-tour` di elemen target; smoke test Playwright.

## Urutan eksekusi

1. Audit keamanan + perbaikan (laporan di `docs/AUDIT-KEAMANAN.md`).
2. Baseline performa.
3. Perbaikan performa + ukur ulang.
4. Onboarding tour staf, lalu klien.
5. Update `PROGRESS.md` + prompt serah terima.
