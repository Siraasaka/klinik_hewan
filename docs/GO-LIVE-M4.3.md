# M4.3 — Hardening dan kesiapan go-live

Status: **belum gate go-live**. Audit ini tidak mengubah schema produksi.

## Terverifikasi

- Guard halaman admin memakai sesi server; Server Action memakai `guardStaff`.
- Sesi staf sekarang hanya mengenali baris `staff.active = true`.
- Endpoint PDF memvalidasi sesi + role owner/admin di server dan memakai `Cache-Control: private, no-store`.
- Keputusan otorisasi tidak memakai `user_metadata`; role diambil dari `staff` melalui RLS.
- Lima view `SECURITY DEFINER` publik tetap diperlukan untuk booking anonim dan direktori staf terbatas; kontrak ini diterima sadar.
- Worker outbox memiliki claim, retry, dead-letter, dan `notification_logs` untuk sukses/gagal.
- Otomasi harian idempotent berdasarkan `idempotency_key` dan tanggal Asia/Jakarta.
- Supabase health advisor kosong. Security advisor masih melaporkan view definer, `pg_trgm` di `public`, dan leaked-password protection.

## [!] Tindakan manual sebelum produksi

- Aktifkan **Leaked password protection** di Supabase Auth.
- Pastikan SMTP produksi terpasang dan tetapkan kebijakan Confirm email; uji signup dengan domain nyata.
- Isi `BOOKING_RATE_LIMIT_HMAC_SECRET` dengan secret acak server-only dan
  konfigurasi reverse proxy agar `x-real-ip`/`x-forwarded-for` hanya dapat ditulis
  oleh proxy tepercaya. Jangan meneruskan header IP dari klien langsung.
- Konfigurasikan dan pantau `SUPABASE_SERVICE_ROLE_KEY`, `WA_WORKER_URL`, `WA_WORKER_TOKEN`, `WA_WORKER_ID`, serta jadwal `automation:daily`.
- Pastikan worker berjalan tunggal/terkoordinasi, alarm untuk `dead` outbox dan kegagalan cron, serta retensi log disepakati.
- Verifikasi backup otomatis Supabase dan lakukan restore drill pada project non-produksi. Rollback aplikasi: deploy artefak sebelumnya; rollback data hanya lewat migrasi kompensasi, bukan `DELETE`/reset produksi.
- Lengkapi UAT dengan data uji: role owner/admin/resepsionis/dokter/paramedis/klien, tanggal WIB pergantian hari, pembayaran confirmed vs pending/failed/refunded, invoice void, pembayaran parsial, serta audit pembayaran/stok/rekam medis/status/ekspor laporan.
- Tetapkan SOP kasir, stok ledger, rekam medis append-only, koreksi, pembayaran, dan siapa yang menerima alert operasional.

## Ditunda dengan alasan

- Rate limit booking publik kini tersedia melalui tabel/RPC shared persistent (`0031_booking_rate_limit.sql`); tetap wajib mengisi secret HMAC dan memverifikasi header IP proxy di deployment.
- Advisor performance (indeks FK, initplan RLS, policy permissive ganda, unused index) tidak diubah: itu optimasi yang perlu benchmark dan bukan bukti bypass akses.
- ACL implementation RPC `app` yang executable oleh `authenticated` masih perlu uji regresi sebelum dicabut; fungsi tetap memvalidasi role dan wrapper public sudah `SECURITY INVOKER`.

## Keputusan rate limit booking publik

Limiter yang dipilih adalah **Postgres Supabase shared/persistent** melalui RPC
atomik di schema `app`, bukan `Map` in-memory dan bukan limiter per instance.
RPC akan menerima sinyal request yang sudah dinormalisasi, menyimpan bucket
berumur pendek dengan expiry/index, lalu mengembalikan `allowed` tanpa membuka
isi tabel ke `anon`. Kunci utama adalah HMAC-SHA256 IP dari header proxy tepercaya;
nomor WhatsApp yang dinormalisasi dipakai sebagai sinyal kedua agar satu IP tidak
menjadi satu-satunya pembatas. Hanya digest yang disimpan, bukan IP mentah.

Kontrak awal sebelum trafik publik besar: batas per IP dan per nomor pada jendela
pendek (saat ini 5/IP dan 3/nomor per menit); nilai final ditetapkan setelah
observasi trafik. RPC harus atomik (advisory lock + upsert), membersihkan bucket
kedaluwarsa, dan **fail closed** bila limiter atau secret HMAC tidak tersedia.
Server Action harus mengambil IP dari proxy yang dikonfigurasi, bukan dari field
form; jika deployment tidak menyediakan header proxy tepercaya, booking ditolak.

Implementasi ada di `0031_booking_rate_limit.sql`, `src/lib/db/booking-rate-limit.ts`,
dan dijalankan sebelum query jadwal ulang maupun insert booking. Verifikasi live:
RLS aktif, `anon` tidak dapat SELECT bucket, RPC dapat dipanggil anon, dan panggilan
ke-4 pada jendela yang sama ditolak. Unique constraint slot tetap menjadi pengaman
terakhir. Secret HMAC production dan validasi header proxy tetap wajib sebelum gate
go-live ditutup.

## Prosedur recovery ringkas

1. Hentikan worker/cron jika mengulang error atau mengirim pesan ganda.
2. Simpan timestamp, request id, dan error dari log; jangan menghapus outbox/audit.
3. Roll back deployment aplikasi ke artefak terakhir yang sehat.
4. Untuk data salah, gunakan koreksi append-only/ledger atau migrasi kompensasi yang direview; jangan update stok manual atau hard-delete rekam medis.
5. Restore database hanya melalui backup Supabase setelah persetujuan owner dan pencatatan waktu cutover.
