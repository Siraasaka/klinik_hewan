# M4.3 — Gate go-live

Status: **GATE BELUM DITUTUP** (diperiksa ulang 4 Des 2026, Sesi 9).
Kode, migrasi, dan konfigurasi repo siap. Sisa item adalah tindakan manual di
Supabase/Vercel, pengujian UAT oleh staf, dan penandatanganan SOP.

Dokumen pendamping:

- `docs/UAT-GO-LIVE.md` — skrip UAT lengkap per peran + kolom hasil.
- `docs/SOP-OPERASIONAL.md` — SOP kasir, stok, rekam medis, pembayaran, alert,
  backup/restore, deploy, dan privasi.
- `docs/MIGRASI-LIVE.md` — pemetaan skema live ↔ repo.

## 1. Papan gate

| # | Item | Status | Bukti / langkah | Penanggung jawab |
|---|---|---|---|---|
| 1 | Kode, test, build | ✅ | `npm run check` 384 test / 34 file, 69/69 SQL; `npm run build`; E2E 17/17 | Teknis |
| 2 | Skema live 0069 | ✅ | 65 entri `list_migrations`, terakhir `billing_non_clinical_profile_login_audit`; 0 tabel `public` tanpa RLS | Teknis |
| 3 | Region fungsi `ap-southeast-1` | ✅ | `curl -I https://klinik-hewan-blue.vercel.app/` → `X-Vercel-Id: sin1::iad1::…`; `vercel.json` → `regions: ["sin1"]` | Teknis |
| 4 | SMTP + Confirm email | ⛔ | Confirm email **aktif** (`mailer_autoconfirm=false`); SMTP kustom terpasang tetapi uji signup 4 Des 14:36 UTC gagal 500 — log auth `534 5.7.9 Please log in with your web browser ... gsmtp` (server Google menolak login pengirim). Perbaiki App Password / ganti provider lalu uji ulang (§3.A) | Admin klinik |
| 5 | Leaked password protection | ⛔ | Butuh paket Pro: Auth → Providers → Email | Admin klinik |
| 6 | Turnstile key asli | 🟡 | Site key produksi asli `0x4AAAAAAGXP6axOpmVl9d9b` terpasang & widget dibuat di bundle produksi; secret `TURNSTILE_SECRET_KEY` belum dapat diverifikasi (challenge diblokir DNS lokal) | Teknis |
| 7 | Secret rate limit + trusted proxy | ⛔ | `BOOKING_RATE_LIMIT_HMAC_SECRET` produksi; header IP belum diverifikasi lewat booking produksi (§3.C) | Teknis |
| 8 | Worker WhatsApp berjalan | ⛔ | Tidak ada consumer; 15 pesan uji menumpuk lalu dibersihkan (§3.D) | Operator |
| 9 | Cron otomasi harian | ✅ | `cron.job` jobid 3 `enqueue-daily-notifications` `0 1 * * *` aktif; RPC idempotent (8 lalu 0 baris) | Teknis |
| 10 | Monitoring & alarm | ⛔ | Query + ambang di §4; tentukan penerima alert | Operator |
| 11 | Backup + restore drill | ⛔ | Free plan tidak punya backup otomatis; tidak ada akses Pro/password DB/Docker | Owner + Teknis |
| 12 | UAT penuh | 🟡 | 69/84 kasus terverifikasi otomatis (unit/E2E/SQL), 15 blocked; tanda tangan staf belum (§2.2) | Owner + staf |
| 13 | SOP + training | ⛔ | `docs/SOP-OPERASIONAL.md`; tanda tangan §8 | Owner |
| 14 | Data produksi bersih | ✅ | Klien/hewan uji manual + E2E dihapus; sisa 3 klien / 1 hewan / 2 kunjungan (SUNSTONE) dan 2 booking nyata; outbox 0 (§2.2) | Teknis |
| 15 | Rollback | ✅ | Prosedur di §7 | Teknis |

Legenda: ✅ selesai/terverifikasi · 🟡 siap di repo, menunggu deploy · ⛔ manual.

## 2. Hasil verifikasi Sesi 7 (4 Des 2026)

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 384 test / 34 file; 69/69 file SQL valid; 2 warning lama `no-img-element` |
| `npm run build` | sukses |
| `npx playwright test` (Edge, `next dev`) | 13/13 lulus |
| Migrasi live | 65 entri; terakhir `0069`; tidak ada drift baru |
| RLS | 0 tabel `public` dengan RLS mati |
| Bucket | `clinic-assets` publik 2 MB; `medical-attachments` privat 10 MB; `profile-photos` privat 5 MB |
| Cron live | hanya `purge-audit-logs` (`5 17 * * *`, sukses terakhir 3 Des 17:05 UTC) |
| Outbox live | 7 `pending` (2 `visit_followup`, 5 `drug`, dibuat 29 Nov 17:24 UTC) — data uji, worker belum pernah jalan |
| Kunjungan uji | 20 baris; 0 kunjungan `transferred_to`; 0 booking pending kedaluwarsa |
| Database | PostgreSQL 17.12, 45 MB |
| Security advisor | 7 view `SECURITY DEFINER`, `pg_trgm` di `public`, 1 RLS tanpa policy (`booking_rate_limit_buckets`, sengaja deny-all), `app.medical_record_guard` tanpa `search_path` tetap, 2 fungsi definer anon (`create_booking`, `log_failed_login`), 10 fungsi definer authenticated, leaked-password mati |
| Performance advisor | 1 `auth_rls_initplan`, 32 `unused_index` (belum ada trafik; tinjau setelah 30 hari) |
| Health advisor | kosong |

Temuan advisor di atas sudah dievaluasi di `docs/AUDIT-KEAMANAN.md` dan
`docs/GO-LIVE-M4.3.md`; tidak ada yang membuka bypass akses baru. Dua fungsi
anon memang pintu publik yang sempit: `create_booking` (divalidasi jadwal +
limiter) dan `log_failed_login` (hanya menulis audit, email dibatasi 254
karakter).

## 2.1 Hasil verifikasi Sesi 8 (4 Des 2026)

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 384 test / 34 file; 69/69 SQL; 2 warning lama `no-img-element` |
| `npm run build` | sukses |
| E2E Edge | 13/13 lulus (178 s) |
| Region produksi | `X-Vercel-Id: sin1::iad1::…` → `sin1` |
| Confirm email | `/auth/v1/settings` → `mailer_autoconfirm=false` (aktif); SMTP kustom belum terverifikasi |
| Turnstile | Site key asli ada di chunk produksi; widget membuat input `cf-turnstile-response`; secret belum terverifikasi |
| Cron | `enqueue-daily-notifications` jobid 3 aktif; dijalankan dua kali → 8 lalu 0 baris (idempotent) |
| UAT SQL | Limiter call ke-4 `false`; delete rekam medis & update ledger/audit ditolak `23001`; overpayment `23514`; parsial 40.000→`partial`, 60.000→`paid`; pending payment tidak dihitung |
| Login gagal | RPC `log_failed_login('Mixed@Example.COM')` → `auth.login_failed`, email `mixed@example.com` (rollback) |
| Bersih-bersih | `scripts/hapus-data-uji.sql` dijalankan; 0 klien/hewan/batch E2E; 15 outbox uji dihapus; outbox kini 0 |
| Sisa data | 11 klien, 9 hewan, 18 kunjungan, 5 invoice, 2 pembayaran — terdiri dari seed (`klien@klinik.test`/Budi) + uji manual lama (`test`, `nera`, `bbt`, `oni`, `dono`, `ger`, `SUNSTONE`, akun email pribadi). **Belum dihapus** karena bukan awalan `E2E`; owner perlu memutuskan |
| Bug UAT | I6: ekspor CSV tidak menulis audit → diperbaiki lewat route `/api/admin/laporan/pendapatan.csv` |

Rincian status per kasus ada di `docs/UAT-GO-LIVE.md` §Hasil eksekusi Sesi 8.

## 2.2 Hasil verifikasi Sesi 9 (4 Des 2026)

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 384 test / 34 file; 69/69 SQL; 2 warning lama `no-img-element` |
| `npm run build` | sukses; 42 route termasuk `/api/admin/laporan/pendapatan.csv` |
| E2E Edge | 17/17 lulus (~230 s), termasuk 4 tes UAT baru + diagnosis/tindakan |
| UAT baru tertutup | A1 (login paramedis), A2 (pengalihan peran), A5 (logout), A7 (anti-loop `/masuk`), D1 (`treatment.create` live), K4 (390 px tanpa scroll samping) |
| Bersih-bersih total | Klien uji manual (`Budi Santoso`, `test`, `nera`×2, `bbt`, `oni`, `dono`, `ger`) + `E2E *` dan seluruh turunannya dihapus |
| Sisa data | 3 klien (`Muhammad Ilham`×2, `SUNSTONE`), 1 hewan, 2 kunjungan, 2 booking nyata, 0 invoice/pembayaran/outbox; audit tetap 505 baris |
| Deploy | Master `5c9da8b` (memuat `30d1eb4`) READY dan ter-alias ke `klinik-hewan-blue.vercel.app`; CSV membalas 403 (route ada), region `sin1` |
| SMTP | Uji signup ke inbox sementara → HTTP 500; log auth `2026-12-04T14:36:45Z` error `534 "5.7.9 Please log in with your web browser..." - gsmtp`; tidak ada user/client uji tersisa |
| Bug UAT | BUG-01 (CSV tanpa audit) sudah diperbaiki dan live |

Rincian status per kasus ada di `docs/UAT-GO-LIVE.md` §Hasil eksekusi Sesi 9.

## 3. Tindakan manual sebelum produksi

### A. Supabase Auth — SMTP, Confirm email, URL

1. **SMTP kustom** (wajib): Dashboard → Authentication → Emails → SMTP Settings.
   Isi host, port 587 (STARTTLS), username, password, sender email, sender name.
   SMTP bawaan hanya mengirim ke email anggota organisasi dan sangat cepat kena
   `email rate limit exceeded`.
2. **Confirm email**: Authentication → Sign In / Providers → Email →
   aktifkan **Confirm email**. Ini mematikan pendaftaran tanpa verifikasi dan
   mengaktifkan batas kirim email per jam.
3. **Site URL & redirect**: Authentication → URL Configuration.
   Site URL = domain produksi. Redirect allow-list minimal
   `https://<domain>/masuk` dan `http://localhost:3000/masuk` (dev).
4. **Rate limit email**: setelah SMTP kustom, naikkan batas di
   Authentication → Rate Limits sesuai kapasitas SMTP.
5. **Leaked password**: Authentication → Providers → Email → aktifkan
   **Prevent use of leaked passwords** (Pro). Bila tetap Free, catat sebagai
   risiko diterima di §8 dan perkuat minimum password ≥ 12 karakter.
6. **Uji**: daftar akun dengan alamat domain nyata → terima email → klik tautan
   → masuk `/portal`; audit `client.signup` muncul. Uji juga email yang sudah
   terdaftar dan password lemah.

### B. Turnstile produksi

1. Cloudflare Dashboard → Turnstile → Add site. Hostname: domain produksi,
   domain `*.vercel.app` yang dipakai, dan `localhost` (dev).
2. Vercel → Project → Settings → Environment Variables (Production):
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY` dari widget
   **asli**. Jangan pakai test key `1x00000000000000000000AA`.
3. Deploy ulang. Uji di jendela privat: widget tampil di `/booking`, submit
   berhasil, token salah/kedaluwarsa ditolak dengan pesan "Verifikasi keamanan
   gagal".
4. Jangan biarkan site key terisi tanpa secret di produksi — server sengaja
   fail-closed sehingga semua booking akan ditolak.

### C. Secret limiter + header IP

1. Buat secret acak ≥ 32 byte, contoh `openssl rand -hex 32` atau
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
2. Set `BOOKING_RATE_LIMIT_HMAC_SECRET` di Vercel **Production** (server-only,
   bukan `NEXT_PUBLIC_`). Tanpa secret di produksi, limiter gagal-tertutup dan
   booking ditolak.
3. Pastikan deployment menerima `x-real-ip` / `x-forwarded-for` dari proxy
   tepercaya. Di Vercel, edge menulis header ini; jangan meneruskan nilai dari
   klien. Bila memakai reverse proxy sendiri, proxy wajib menimpa kedua header
   dan memblokir header kiriman klien.
4. Uji: 4 booking dari IP + nomor yang sama dalam satu menit → panggilan ke-4
   ditolak "Terlalu banyak permintaan". Unique slot tetap menjadi pengaman
   terakhir.

### D. Worker WhatsApp + cron otomasi

Worker (satu consumer, mesin yang sama dengan OpenWA):

```bash
WA_PROVIDER=openwa
SUPABASE_URL=https://qbohhnodbckqmftepkqw.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
WA_WORKER_URL=http://127.0.0.1:8000
WA_WORKER_TOKEN=...
WA_WORKER_ID=klinik-1
OUTBOX_LIMIT=20
npm run worker:notifications
```

Jalankan tiap 1 menit lewat Task Scheduler/pm2/cron. Worker memakai claim lock,
retry backoff, dan dead-letter; jangan menjalankan dua consumer paralel tanpa
koordinasi.

Cron enqueue harian — **sudah aktif di live** (jobid 3, `0 1 * * *`, Sesi 8).
Migrasi 0049 memuat blok yang sama; job sebelumnya tidak ada di `cron.job` dan
ditambahkan manual. Aktifkan worker bersamaan agar antrean tidak menumpuk:

```sql
-- Jalankan sekali di SQL Editor Supabase. Idempotent.
select cron.unschedule(jobid)
from cron.job
where jobname = 'enqueue-daily-notifications';

select cron.schedule(
  'enqueue-daily-notifications',
  '0 1 * * *', -- 08.00 WIB
  $$select public.enqueue_daily_notifications()$$
);

select jobid, jobname, schedule, active from cron.job order by jobid;
```

Verifikasi: keesokan hari `cron.job_run_details` mencatat status `succeeded`;
outbox bertambah hanya untuk tanggal berjalan (idempotent per
`idempotency_key`). Tombol **Jalankan sekarang** di `/admin/pengingat` memakai
RPC yang sama untuk uji manual.

### E. Backup, restore, dan storage

Lihat prosedur rinci di §5 dan `docs/SOP-OPERASIONAL.md` §7. Ringkas:

- **Free plan tidak punya backup otomatis.** Untuk data medis, naikkan ke Pro
  (daily backup 7 hari) sebelum go-live, atau jadwalkan `supabase db dump`
  harian dari mesin dengan Docker + simpan off-site.
- Backup database **tidak** menyertakan objek Storage. Cadangkan bucket
  `medical-attachments` dan `profile-photos` terpisah; `clinic-assets` publik
  tetap perlu salinan.
- Lakukan restore drill ke project non-produksi dan catat hasilnya di §5.

### F. UAT + SOP

- Jalankan seluruh `docs/UAT-GO-LIVE.md` dengan akun per peran dan data berawalan
  `E2E`. Kasus yang belum tercakup E2E: paramedis end-to-end, pembayaran
  pending/failed/refunded, invoice void, pembayaran parsial, pergantian hari
  WIB, laporan CSV/PDF, dan audit aksi sensitif.
- Bacakan `docs/SOP-OPERASIONAL.md` ke staf, isi matriks penerima alert, lalu
  tanda tangan §8.

### G. Cutover data

1. Pastikan tidak ada UAT yang masih berjalan.
2. ~~Jalankan `scripts/hapus-data-uji.sql`~~ **Sudah dijalankan 4 Des 2026**:
   klien/hewan/batch `E2E-*` dan turunannya 0 baris. Sesi 9 juga menghapus
   klien/hewan uji manual (`Budi Santoso`, `test`, `nera`, `bbt`, `oni`, `dono`,
   `ger`) beserta turunannya. Audit dipertahankan.
3. ~~Hapus 7 baris outbox uji 29 Nov~~ **Sudah dihapus 4 Des 2026** (15 baris
   pending, semuanya data uji; outbox kini 0). Sebelum menghapus, pastikan
   query ini tidak menampilkan pesan pelanggan nyata:
   ```sql
   select id, template_key, status, created_at from notification_outbox
   where status = 'pending' order by created_at;
   ```
4. Ganti akun seed (`@klinik.test`) dengan akun staf nyata; nonaktifkan akun uji
   lewat menu Pegawai. Jangan menghapus baris `staff` (audit & FK).
5. Isi identitas klinik di **Pengaturan** (nama, tagline, jam, alamat, peta,
   WhatsApp, sosmed, foto). Landing dan portal membaca nilai ini.
6. Simpan salinan `.env` produksi di password manager; jangan commit.

## 4. Monitoring dan alarm

Jalankan minimal tiap 5 menit (uptime monitor, cron, atau Supabase scheduled
query) dan kirim ke saluran yang dipantau (WhatsApp/Slack/email operasional).

```sql
-- Worker: dead-letter & antrean macet
select count(*) filter (where status = 'dead') as dead,
       count(*) filter (where status = 'pending'
         and scheduled_at < now() - interval '15 minutes') as pending_lama,
       count(*) filter (where status = 'processing'
         and locked_at < now() - interval '10 minutes') as processing_macet
from notification_outbox;

-- Cron: jadwal aktif dan hasil terakhir
select jobname, schedule, active from cron.job order by jobname;
select jobname, status, start_time, return_message
from cron.job_run_details order by start_time desc limit 20;

-- Kunjungan yang menggantung di modul non-klinis
select count(*) from visits
where transferred_to is not null and status = 'checked_in'
  and updated_at < now() - interval '24 hours';

-- Booking publik yang belum diputuskan setelah jamnya lewat
select count(*) from booking_requests
where status = 'pending' and scheduled_at < now();

-- Retensi audit
select count(*), min(created_at) from audit_logs;
```

| Sinyal | Ambang | Tindakan |
|---|---|---|
| Outbox `dead` | ≥ 1 | Hentikan worker, periksa `last_error` + `notification_logs`, kirim ulang lewat `/admin/pengingat` setelah akar masalah jelas |
| Outbox pending | > 20 atau tertua > 15 menit | Cek worker hidup, kredensial OpenWA, dan koneksi Supabase |
| Outbox processing macet | > 10 menit | Worker mati saat memproses; tunggu lock timeout, lalu requeue |
| Cron `succeeded` | tidak ada dalam 25 jam | Cek `cron.job` + log; jalankan manual dari `/admin/pengingat` |
| `transferred_to` menggantung | > 24 jam | Selesaikan modul atau koreksi lewat DB dengan audit |
| Backup | gagal/tidak ada | Eskalasi ke owner; jangan deploy perubahan skema |

Penerima alert dan jam jaga diisi di `docs/SOP-OPERASIONAL.md` §6.

## 5. Prosedur backup & restore drill

**RPO/RTO yang disarankan:** RPO ≤ 24 jam (harian), RTO ≤ 4 jam.

### Jika memakai Pro

1. Dashboard → Database → Backups: pastikan backup harian muncul.
2. Unduh/verifikasi bukti backup terakhir (tanggal + ukuran).
3. Restore drill **tidak** dilakukan di produksi. Buat project staging,
   jalankan `supabase db dump` dari produksi (read-only), restore ke staging,
   lalu verifikasi daftar di bawah.
4. Opsional: aktifkan PITR bila RPO < 24 jam dibutuhkan.

### Jika tetap Free

Free plan tidak punya backup otomatis. Pilih salah satu:

- Naikkan ke Pro (disarankan untuk rekam medis), atau
- Jadwalkan dari mesin dengan Docker + `psql`:
  ```bash
  npx supabase db dump --db-url "<connection-string>" -f roles.sql --role-only
  npx supabase db dump --db-url "<connection-string>" -f schema.sql
  npx supabase db dump --db-url "<connection-string>" -f data.sql --use-copy --data-only
  ```
  Simpan ketiga file off-site (object storage terenkripsi), retensi ≥ 30 hari,
  dan uji restore bulanan ke project scratch.

### Verifikasi setelah restore

- Login satu akun staf dan satu akun klien berhasil.
- Jumlah baris tabel inti sama dengan sumber: `clients`, `pets`, `visits`,
  `medical_records`, `prescriptions`, `invoices`, `payments`,
  `stock_movements`, `audit_logs`.
- `select count(*) ... relrowsecurity` = 0 tabel tanpa RLS.
- Trigger append-only menolak `delete from medical_records` (uji dalam
  transaksi `rollback`).
- Saldo stok `v_batch_remaining` cocok dengan ledger.
- Bucket dan policy Storage ikut terbentuk; objek Storage dipulihkan dari
  salinan terpisah (bukan dari backup DB).
- Catat waktu mulai/selesai, backup yang dipakai, dan selisih data di §5 tabel
  bukti.

## 6. Keputusan rate limit booking publik

Limiter adalah **Postgres Supabase shared/persistent** melalui RPC atomik di
schema `app`, bukan `Map` in-memory dan bukan limiter per instance. RPC menerima
sinyal request yang sudah dinormalisasi, menyimpan bucket berumur pendek dengan
expiry/index, dan mengembalikan `allowed` tanpa membuka isi tabel ke `anon`.
Kunci utama adalah HMAC-SHA256 IP dari header proxy tepercaya; nomor WhatsApp
yang dinormalisasi dipakai sebagai sinyal kedua. Hanya digest yang disimpan,
bukan IP mentah.

Batas awal: 5/IP dan 3/nomor per menit; nilai final ditetapkan setelah observasi
trafik. RPC atomik (advisory lock + upsert), membersihkan bucket kedaluwarsa,
dan **fail closed** bila limiter atau secret HMAC tidak tersedia. Server Action
mengambil IP dari proxy, bukan field form. Implementasi:
`0031_booking_rate_limit.sql`, `0040_booking_rate_limit_key.sql`,
`src/lib/db/booking-rate-limit.ts`. Unique slot tetap pengaman terakhir.

`booking_rate_limit_buckets` sengaja RLS aktif **tanpa policy** (deny-all);
hanya RPC yang boleh menyentuhnya. Ini alasan advisor
`rls_enabled_no_policy` diterima.

## 7. Prosedur recovery

1. Hentikan worker/cron jika mengulang error atau mengirim pesan ganda.
2. Simpan timestamp, request id, dan error dari log; jangan menghapus
   outbox/audit.
3. Roll back deployment aplikasi ke artefak terakhir yang sehat (Vercel →
   Deployments → Promote). Jangan revert migration yang sudah live.
4. Untuk data salah, gunakan koreksi append-only/ledger atau migrasi kompensasi
   yang direview; jangan update stok manual atau hard-delete rekam medis.
5. Restore database hanya melalui backup setelah persetujuan owner dan
   pencatatan waktu cutover. Setelah restore, jalankan ulang verifikasi §5 dan
   aktifkan kembali worker/cron.
6. Catat insiden (waktu, dampak, akar masalah, tindakan) di `PROGRESS.md` atau
   tiket operasional.

## 8. Sign-off go-live

Tanggal cutover: ____ / ____ / ______

| Peran | Nama | Konfirmasi | Tanggal |
|---|---|---|---|
| Owner klinik | | Semua item ⛔ selesai; risiko Free plan/leaked-password diterima | |
| Admin/Teknis | | Deploy `sin1`, env produksi, Turnstile, limiter, rollback siap | |
| Operator | | Worker + cron + alarm berjalan; penerima alert diisi | |
| Penanggung jawab UAT | | `docs/UAT-GO-LIVE.md` lulus; SOP dibacakan | |

**Go-live hanya boleh dinyatakan bila seluruh item ⛔ di §1 berubah menjadi ✅
dan tabel ini terisi.**
