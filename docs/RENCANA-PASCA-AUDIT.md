# Rencana Pasca-Audit — Kerja Multi-Sesi

> Dibuat 3 Des 2026 setelah audit menyeluruh (riwayat sesi, kode, git, DB live).
> Status: **Sesi 1–6 selesai; Sesi 7 (gate go-live) berjalan** (4 Des 2026).
> Branch Sesi 7: `feat/go-live-gate`.
> Berikutnya: tindakan manual Supabase/Vercel + UAT + SOP, lalu cutover.
> **Belum ada perubahan schema produksi di Sesi 7.** Dokumen ini hanya rencana.
> Status detail per sesi tetap dicatat di `PROGRESS.md` saat sesi itu selesai.

## 0. Fakta baseline yang harus diketahui setiap sesi

1. **DB live ↔ repo** — ✅ direkonsiliasi di Sesi 1. Pemetaan lengkap ada di
   `docs/MIGRASI-LIVE.md`. Ringkasnya:
   - Migrasi live `0061_medical_record_amend_archive` → file repo `0062_...`
     (kolom + RPC arsip sudah live; migrasi idempotent).
   - `0058_invoice_updated_at` → file repo `0063_...` (0058 dipakai retensi audit).
   - `0058_audit_log_retention`, `0059_vitals_weight_sync`,
     `0060_portal_booking_requests` ada di live walau tidak tercatat di
     `list_migrations`.
2. **Deploy**: `master` sudah di-push (3 Des 2026). Vercel tetap perlu dipastikan
   menjalankan commit `1c1aabc` — cek dashboard setelah sesi ini.
3. **Dua kebutuhan eksplisit belum ada**: lampiran rekam medis (gambar/PDF) dan
   admin menulis/mengedit rekam medis (diblokir di UI, Server Action, dan RLS).
4. **Dokumentasi basi**: `docs/ALUR-APLIKASI.md` dan `PROGRESS.md` memuat klaim lama.

## 1. Keputusan (dikunci 3 Des 2026)

| # | Keputusan | Nilai |
|---|---|---|
| D1 | Admin menulis rekam medis | **A — penulis penuh**: SOAP, diagnosis, tindakan, resep, approve dosis. Dispense tetap dokter/paramedis (sesuai RPC). Dibuka serentak di UI + Server Action + RLS; pengecualian aturan "hanya dokter" ditulis di `AGENTS.md` + ADR. |
| D2 | Branch `fitur/rekam-medis-versi-arsip` | **A — merge** ke master: renumber migrasi (bentrok `0061`), adaptasi UI ke `/admin/pemeriksaan/[visitId]`, migrasi idempotent karena live sudah punya kolom/RPC. |
| D3 | Lampiran rekam medis | **Diterapkan sesuai usulan**: PNG/JPEG/WebP/PDF, maks **10 MB/file**, bucket **privat** `medical-attachments`, akses mengikuti `medical_records_read`. Unggah: admin/dokter/paramedis. Hapus: **tidak ada hard delete** — admin boleh arsipkan baris lampiran (soft delete) dengan audit, file tetap di storage. |
| D5 | Booking portal | **Hibrida**: dari landing `/booking` tanpa login = anonim (seperti sekarang). Bila sesi klien aktif, booking **wajib terikat** `booking_requests.client_id`. `my_booking_requests` pindah ke FK; email/nomor jadi cadangan untuk data lama. |
| D4 | Kabar rawat inap & chat | **A — bangun "Kabar"** (portal, read-only dari `boarding_logs`). Chat ditunda. |
| D6 | Billing layanan non-klinis | **B — kunjungan tidak ditutup saat transfer.** Kunjungan ditandai `transferred_to`, modul menutupnya ke `awaiting_payment` saat selesai; invoice lewat jalur kunjungan yang ada. |

Semua keputusan sudah dikunci (3 Des 2026). Sesi dikerjakan berurutan sesuai §3;
jangan lompat ke sesi berikutnya sebelum verifikasi sesi sebelumnya hijau.

### 1a. Maksud D4 (klarifikasi)

Fitur **admin** rawat inap memang sudah selesai: hunian, catatan harian, pulangkan,
bento kandang, tarif, dan penagihan boarding. Yang belum ada adalah sisi **klien**:
blueprint M3 menjanjikan "kabar rawat inap" (klien melihat kondisi hewannya saat
dirawat/dititip) dan "chat". Landing sekarang menulis "*Kabar harian dikirim ke klien*"
(`src/app/page.tsx:78`), padahal tidak ada halaman portal maupun notifikasi yang
mengirimnya.

Kabar baiknya: RLS sudah mengizinkan pemilik membaca (`boarding_logs_read` →
`app.owns_pet`). Jadi pilihannya:
- **A. Bangun "Kabar"** — halaman read-only di portal (log harian hewan miliknya).
  Murah: 1 halaman + query, tanpa migrasi. Opsional: notifikasi WA ke outbox tiap log.
- **A+. Bangun Kabar + chat** — chat = kirim pesan ke `notification_outbox`
  (tanpa realtime). Lebih besar, dan WA tetap manual dari sisi klinik.
- **B. Hapus klaim** dari landing, jangan bangun. (Chat otomatis tidak dibangun.)

Rekomendasi: **A** (kabar saja), chat ditunda. **Dipilih: A.**

### 1b. Maksud D6 (dua pilihan billing non-klinis)

Masalah: transfer kunjungan ke grooming/vaksinasi/rawat-inap menutup kunjungan
(`cancelled`), sedangkan invoice hanya bisa dibuat dari kunjungan berstatus
`in_exam/treatment/awaiting_payment` dan hanya menarik layanan kunjungan + tindakan +
obat + boarding. Jadi biaya grooming/vaksin tidak punya jalan ke Kasir.

- **A. Tagihan dari modul.** Grooming/vaksin/boarding membuat invoice sendiri
  (RPC baru, `ref_type` per modul), Kasir menampilkan "Tagihan non-klinis".
  Pro: alur Fase 4 (kunjungan ditutup saat pindah) tetap; tidak ada kunjungan
  menggantung. Con: migrasi + RPC + daftar baru di Kasir; lebih banyak kode.
- **B. Jangan tutup kunjungan saat transfer.** Kunjungan dibiarkan `checked_in`
  sampai modul selesai, lalu modul memindahkannya ke `awaiting_payment`; invoice
  memakai `visits.service_id` seperti biasa. Pro: satu jalur Kasir, tanpa RPC baru.
  Con: kunjungan menggantung di luar antrean klinis (perlu aturan/penanda "di modul
  X"), dan mengubah perilaku Fase 4 yang sudah disetujui.
- **C. Biarkan (tanpa perubahan)** — kasir menagih manual di luar sistem. Tidak disarankan.

Rekomendasi awal: **A**. **Dipilih: B** — kunjungan tetap terbuka, dengan penanda
`visits.transferred_to` agar tidak tampil di antrean klinis; modul menutupnya ke
`awaiting_payment` saat layanan selesai. Konsekuensi: perilaku `closeTransferredVisit`
diganti dan antrean perlu tahu status "di modul lain".

## 2. Aturan kerja (ringkas — turunan `AGENTS.md`)

- Satu sesi = satu branch (`feat/...` / `chore/...`), jangan kerja langsung di `master`.
- `npm run check` wajib hijau sebelum commit; diff ≤ ~400 baris per tugas.
- Tabel baru wajib `ENABLE ROW LEVEL SECURITY` + policy + `GRANT` (lihat `0010_grants.sql`).
- Aksi sensitif wajib `audit_logs`. Rekam medis append-only, uang `bigint`, stok lewat ledger.
- Migrasi ditulis append-only; **jangan** pakai nomor yang sudah terpakai di live.
- Update `PROGRESS.md` + tampilkan prompt lanjutan di akhir sesi.

## 3. Urutan sesi

### Sesi 1 — Rekonsiliasi skema & deploy (Critical, memblokir sesi lain)

**Status: selesai 3 Des 2026** (commit `1c1aabc`). Hasil: branch arsip di-merge,
`0062`/`0063`, `docs/MIGRASI-LIVE.md`, `npm run check` hijau, master ter-push.

**Tujuan:** satu sumber kebenaran migrasi; deploy = commit terbaru.

Langkah:
1. `git fetch --all`; bandingkan isi `supabase/migrations/` dengan `list_migrations`
   (MCP Supabase) — buat tabel pemetaan di `docs/MIGRASI-LIVE.md`
   (versi live → file repo → status applied).
2. Jalankan D2. Bila merge: pindahkan file ke nomor bebas berikutnya (mis. `0062_`),
   sesuaikan UI branch ke rute `/admin/pemeriksaan/[visitId]` yang sekarang, dan
   pastikan migrasi idempotent (kolom/RPC sudah ada di live → jangan gagal saat replay).
3. Rapikan nomor kembar: rename salah satu `0058_*` (mis. `0058b_invoice_updated_at.sql`),
   catat alasan di `docs/MIGRASI-LIVE.md`. Jangan hapus isi.
4. Verifikasi `npm run validate:sql` + `npm run check`, push `master`.

Selesai bila: setiap migrasi live punya file di repo (atau tercatat sengaja),
tidak ada nomor file kembar, `master` ter-push, `.next` deploy memakai commit itu.

### Sesi 2 — Admin menulis/mengedit rekam medis (High; D1=A)

**D1 terkunci:** admin = penulis penuh (SOAP, diagnosis, tindakan, resep, approve
dosis). Dispense tetap dokter/paramedis. Pengecualian aturan "hanya dokter" ditulis
di `AGENTS.md` + ADR baru.

**File:** `src/lib/domain/medical-record.ts`, `src/app/admin/medis/actions.ts`,
`src/app/admin/pemeriksaan/[visitId]/page.tsx`, migrasi RLS baru,
`supabase/migrations/0057_*`-style (policy `medical_records_write`, `diagnoses_*`,
`treatments_*`), test domain.

Wajib dibuka **serentak di 3 lapis** (UI tombol, `guardStaff`, RLS) — bukan hanya UI.
Sesuaikan aturan repo: bila admin diberi approve dosis, tulis pengecualiannya di
`AGENTS.md` + ADR. "Edit" = baris versi baru (`supersedes_id`) atau pakai mekanisme
branch D2 — bukan UPDATE isi klinis.

Verifikasi: test domain jalur gagal, uji RLS live dalam transaksi `ROLLBACK`
(admin insert/approve, klien ditolak), audit tercatat, `npm run check`.

### Sesi 3 — Lampiran rekam medis (High; setelah Sesi 1 & D1)

**Spesifikasi terkunci (D3):** PNG/JPEG/WebP/PDF, maks 10 MB/file, bucket privat,
akses mengikuti `medical_records_read`, unggah admin/dokter/paramedis, tanpa hard
delete (admin boleh arsipkan lampiran + audit).

**Sketsa (bukan kode final):**
- Migrasi: tabel `medical_record_attachments` (id, `medical_record_id` FK,
  nama asli, mime, ukuran, `storage_path`, `uploaded_by`, `archived_at`,
  `created_at`) + index FK + RLS baca mengikuti `medical_records_read`
  + `ENABLE RLS` + GRANT.
- Bucket **privat** `medical-attachments`; policy storage: path diawali
  `medical_record_id/...`, akses hanya bila baris rekam medis terlihat oleh user.
- Server Action: unggah (validasi MIME & ukuran) + unduh lewat **signed URL**
  berumur pendek. Jangan pernah `getPublicUrl`.
- UI: daftar + unggah + tombol buka/unduh di ruang pemeriksaan (dan arsip medis).
- Audit: `medical_record.attachment_add` / `_archive`.

Verifikasi: unggah PDF + gambar, role tanpa akses ditolak (`403`/`42501`),
URL publik tidak bisa diakses tanpa sesi, `npm run check`.

### Sesi 4 — Booking → akun klien + Kabar rawat inap (High; D4=A, D5 terkunci)

**D5 terkunci — hibrida:**
- Bookings dari `/booking` tanpa sesi tetap **anonim** (tidak berubah).
- Bila sesi klien aktif, `create_booking`/Server Action mengisi
  `booking_requests.client_id` (FK nullable, migrasi baru).
- `my_booking_requests` memakai FK `client_id`; pencocokan email/nomor hanya
  cadangan untuk data lama.
- Cek `booking/actions.ts` masih memakai client anon (`src/lib/supabase/public.ts`)
  — bila sesi ada, tulis lewat client sesi atau RPC berparameter `client_id`
  yang divalidasi dari `auth.uid()` (jangan percaya argumen).
- Verifikasi IDOR lintas klien (URL langsung → 404), E2E portal booking.

**D4=A — bangun "Kabar" (chat ditunda).** Halaman portal read-only:
- Daftar hewan yang sedang dirawat/dititip (dari `boarding_stays` aktif) + log
  harian (`boarding_logs`) terbaru per hewan. RLS `owns_pet` sudah mengizinkan,
  jadi **tanpa migrasi**.
- Tambah item nav portal + tautan dari beranda portal. Klaim landing jadi benar.
- Chat tidak dibangun; tombol "Hubungi klinik" boleh mengarah ke WA klinik.

### Sesi 5 — Pengaturan → landing + dokumentasi (Medium/High)

- `src/lib/clinic-info.ts`: petakan `opening_hours`, `name`, `tagline`; render di
  `src/app/page.tsx` (ganti hardcode); favicon/icon dari `clinic_settings`
  (`layout.tsx` metadata); label sosmed custom/LinkedIn.
- Buat `docs/ALUR-FITUR.md` (alur per fitur, bahasa Indonesia, untuk pengguna web),
  pindahkan `docs/ALUR-APLIKASI.md` ke `docs/archive/`, benarkan klaim basi di
  `PROGRESS.md` (Pengaturan/Pegawai sudah DB-backed, retensi audit sudah live).
- Verifikasi: `npm run build`, smoke landing 390px/1440px.

### Sesi 6 — Sisa medium (D6=B)

- **Billing non-klinis (D6=B):** ganti `closeTransferredVisit` jadi penanda
  `visits.transferred_to` (migrasi baru + update `v_visit_queue` agar kunjungan
  yang dipindah tidak tampil di antrean klinis). Saat layanan modul selesai
  (grooming selesai, vaksin diberikan, rawat inap pulang), modul memindahkan
  kunjungan ke `awaiting_payment`; Kasir memakai `create_invoice_from_visit`
  yang sudah ada (layanan kunjungan ikut tertagih).
- Verifikasi & lengkapi transisi `paid → completed` (tombol/aksi di Kasir atau Riwayat).
- Product tour staf (rencana `docs/archive/RENCANA-BERIKUTNYA.md` §3) — tanpa dependency baru.
- Foto profil klien/hewan: bucket + policy + UI (`pets.photo_path` sudah ada).
- Audit login gagal (`masuk/actions.ts`) + jalankan E2E penuh (10 spec).

### Sesi 7 — Gate go-live (manual, pandu user)

**Status: berjalan 4 Des 2026** (branch `feat/go-live-gate`). Hasil repo: gate
doc diperbarui, UAT + SOP dibuat, `vercel.json` region `sin1`, verifikasi
`check`/`build`/E2E. Temuan live: cron `enqueue-daily-notifications` tidak ada,
7 outbox uji menumpuk, 20 kunjungan uji. Sisa: tindakan manual Supabase/Vercel,
backup drill, UAT, dan sign-off.

Checklist `docs/GO-LIVE-M4.3.md`: SMTP/Confirm email, backup/restore drill,
monitoring worker/cron, region deploy `ap-southeast-1`, Turnstile key di Vercel,
leaked-password (butuh paket Pro), UAT penuh + SOP.

## 4. Backlog Low (jangan dikerjakan sebelum di atas selesai)

QRIS dinamis/webhook, DP/cicilan, M5 AI, hapus pegawai, CSV ringkasan laporan,
kode mati `soon` di `nav.ts`, bersihkan branch basi, foto hero/FAQ landing,
risiko arsip klien (login portal tidak dicabut, arsip tidak transaksional).

## 5. Template prompt sesi baru

```
Lanjutkan proyek Klinik Hewan (C:\Users\Ikhwan\Downloads\Klinik Hewan; path ber-spasi).
Baca berurutan: AGENTS.md → PROGRESS.md → docs/RENCANA-PASCA-AUDIT.md.
Kerjakan SESI <n>: <judul>. Branch baru dari master.
Keputusan yang sudah disetujui: <D1/D2/...>.
Jangan sentuh di luar scope sesi ini. Ikuti aturan repo (RLS+GRANT, audit,
uang bigint, stok ledger, rekam medis append-only). Akhiri dengan:
npm run check hijau (lampirkan output), update PROGRESS.md, dan prompt sesi berikutnya.
```
