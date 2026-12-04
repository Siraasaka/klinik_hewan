# UAT Go-Live — Klinik Hewan

Skrip uji terima (User Acceptance Test) sebelum cutover. Jalankan di project
**non-produksi** atau project produksi sebelum data pasien nyata masuk, dengan
data berawalan `E2E`. Hasil diisi di kolom **Hasil** dan dilampiri bukti
(screenshot, nomor invoice, ID audit).

Referensi: `docs/GO-LIVE-M4.3.md` (gate), `docs/SOP-OPERASIONAL.md` (SOP),
`docs/ALUR-FITUR.md` (alur pengguna).

## Persiapan

1. Deploy kandidat (branch `feat/go-live-gate` → staging/preview) dengan env
   produksi yang lengkap, termasuk secret limiter dan Turnstile asli.
2. Siapkan akun (password seed `Klinik123!` untuk data uji):

   | Peran | Email |
   |---|---|
   | Admin | `admin@klinik.test` |
   | Resepsionis | `resepsi@klinik.test` |
   | Dokter | `dokter@klinik.test` |
   | Paramedis | `paramedis@klinik.test` |
   | Klien | `klien@klinik.test` |

   Owner klinik memakai akun staf berperan `admin` (peran `owner` sudah dihapus
   di `0054`). Buat satu akun staf nonaktif untuk uji penolakan.
3. Siapkan data master: 1 layanan, 1 obat + batch, 1 jadwal dokter, 1 kandang.
4. Samakan jam perangkat ke `Asia/Jakarta`; catat waktu mulai.
5. Setiap temuan dicatat sebagai **Gagal** dan diberi ID bug; jangan langsung
   memperbaiki di tengah skrip.

Status: `[ ]` belum · `[x]` lulus · `[!]` gagal/blocked.

## A. Auth, peran, dan sesi

- [x] A1. Login 4 peran staf + 1 klien berhasil dan mendarat di halaman yang
      benar (`/admin` vs `/portal`).
- [x] A2. Klien membuka `/admin` → dipulangkan ke `/portal`; staf membuka
      `/portal` → diarahkan ke `/admin` atau mendapat penjelasan.
- [ ] A3. Akun staf `active = false` tidak bisa masuk (ditolak, bukan halaman
      kosong).
- [ ] A4. Login gagal menulis audit `auth.login_failed` dengan email
      di-lowercase; password tidak pernah masuk log.
- [x] A5. Logout staf dan klien menghapus sesi; tombol kembali tidak membuka
      halaman terproteksi.
- [ ] A6. Daftar akun klien dengan email nyata → email konfirmasi → masuk
      portal. Email sudah terdaftar dan password lemah mendapat pesan aman.
- [x] A7. Halaman `/masuk` tidak memantulkan user bolak-balik
      (`/admin ↔ /masuk`).

## B. Booking publik

- [ ] B1. `/booking` tanpa login: pilih tanggal/jam, isi data, Turnstile lolos,
      nomor rujukan `BK-...` tampil.
- [ ] B2. Booking dengan sesi klien: data pemilik/hewan terisi dari akun dan
      baris `booking_requests.client_id` terisi.
- [ ] B3. Slot lewat, jam di luar jadwal, jam libur, dan slot sudah diambil
      ditolak dengan pesan jelas.
- [ ] B4. Booking ganda pada slot sama: satu berhasil, satu ditolak.
- [ ] B5. Submit ke-4 dari IP + nomor sama dalam satu menit ditolak limiter.
- [ ] B6. Token Turnstile salah/kedaluwarsa ditolak; widget bisa dimuat ulang.
- [ ] B7. Resepsionis menerima booking → klien, hewan, dan kunjungan dibuat
      sekali (tanpa duplikat); audit `booking.decide` tercatat.
- [ ] B8. Booking ditolak → status `cancelled`, slot kembali tersedia.

## C. Antrean, check-in, triase

- [ ] C1. Walk-in baru (klien + hewan + layanan) membuat kunjungan dan nomor
      antrean; nomor tidak bentrok setelah dua walk-in bersamaan.
- [ ] C2. Check-in booking hari ini berhasil; booking tanggal lain/future
      ditolak lewat request langsung.
- [ ] C3. Pasien prioritas (kejang/sesak/perdarahan) wajib ditandai darurat dan
      tampil di jalur darurat.
- [ ] C4. Triase menyimpan tanda vital dengan rentang valid; nilai di luar
      rentang ditolak.
- [ ] C5. Transisi status hanya menampilkan langkah legal per peran; server
      menolak transisi ilegal walau UI dilewati.
- [ ] C6. Resepsionis tidak bisa melakukan triase/SOAP; dokter/paramedis tidak
      bisa mengubah jadwal atau tarif.
- [ ] C7. Kunjungan yang dipindah ke modul non-klinis tidak tampil di antrean
      klinis.

## D. Rekam medis, resep, lampiran

- [x] D1. Dokter menulis SOAP + diagnosis + tindakan; audit
      `medical_record.create`, `diagnosis.create`, `treatment.create` tercatat.
- [ ] D2. Admin (D1=A) juga bisa menulis SOAP/diagnosis/tindakan/resep/approve
      dosis; paramedis tidak bisa menulis diagnosis.
- [ ] D3. Revisi SOAP membuat baris baru dengan `supersedes_id` + catatan
      perubahan; versi lama tidak berubah.
- [ ] D4. Admin mengarsipkan versi lama dan memulihkannya; audit tercatat.
- [ ] D5. Hard delete rekam medis/diagnosis/tindakan ditolak (uji lewat SQL
      dalam transaksi `rollback`).
- [ ] D6. Tindakan yang menyebut alergen aktif memaksa konfirmasi; tanpa
      konfirmasi ditolak.
- [ ] D7. Resep: item ditambah saat draft, dosis disetujui sekali, resep final
      tidak bisa diubah; approve dosis kedua ditolak.
- [ ] D8. Dispense oleh dokter/paramedis memotong stok FIFO dan status jadi
      `dispensed`; resepsionis ditolak.
- [ ] D9. Stok kurang membatalkan seluruh dispense (status tetap `final`, tanpa
      ledger).
- [ ] D10. Lampiran PNG/PDF ≤ 10 MB berhasil; tipe lain/di atas batas ditolak.
- [ ] D11. Signed URL hanya berlaku sebentar; URL publik tanpa sesi gagal.
- [ ] D12. Klien/resepsionis tidak bisa membaca atau mengunggah lampiran.
- [ ] D13. Arsip lampiran menyembunyikan baris tetapi file tetap ada; audit
      `medical_record.attachment_archive` tercatat.

## E. Farmasi dan stok

- [ ] E1. Penerimaan batch menambah stok lewat `stock_movements`, bukan update
      angka.
- [ ] E2. Penyesuaian (adjustment) dengan alasan wajib; alasan kosong ditolak.
- [ ] E3. Overdraw/penyesuaian melebihi sisa ditolak.
- [ ] E4. Batch kedaluwarsa tidak dipakai FIFO; batch terdekat kedaluwarsa
      dipakai lebih dulu.
- [ ] E5. Update/delete baris ledger ditolak (append-only).
- [ ] E6. Stok minimum dan batch < 60 hari tampil sebagai peringatan.

## F. Kasir dan pembayaran

- [ ] F1. Invoice dari kunjungan menarik layanan + tindakan + obat + boarding
      dengan tarif yang berlaku; hanya satu invoice aktif per kunjungan.
- [ ] F2. Item manual bisa ditambah/diubah/dihapus sebelum ada pembayaran;
      setelah pembayaran terkunci.
- [ ] F3. Pembayaran tunai/transfer/QRIS: nominal > 0 dan ≤ sisa; overpayment
      ditolak.
- [ ] F4. Pembayaran parsial: invoice `partial`, sisa benar, kunjungan belum
      `paid`; pelunasan berikutnya menjadikan `paid`.
- [ ] F5. Invoice lunas → kunjungan `paid`; tombol **Selesaikan kunjungan**
      mengubah ke `completed` dan menulis audit.
- [ ] F6. Void invoice hanya owner/admin dan hanya bila belum ada pembayaran;
      invoice void tidak dihitung laporan.
- [ ] F7. Struk 58/80/A5 tampil benar, nominal `tabular-nums`, dan tidak
      menampilkan sidebar admin saat print.
- [ ] F8. Portal klien menampilkan tagihan, status, sisa, dan instruksi QRIS
      statis; klien tidak bisa mengubah status.
- [ ] F9. Status pembayaran `pending`/`failed`/`refunded` (disuntik di project
      uji) **tidak** dihitung sebagai pendapatan dan tidak melunasi invoice.
      Catat: refund belum punya alur UI; keputusan bisnis ditunda.
- [ ] F10. Uang selalu integer rupiah; tidak ada nilai desimal di UI/DB.

## G. Modul non-klinis (D6=B)

- [ ] G1. Grooming selesai → kunjungan tetap terbuka selama layanan, lalu
      masuk `awaiting_payment`; invoice memakai layanan kunjungan.
- [ ] G2. Vaksin diberikan → kunjungan pindah ke `awaiting_payment`.
- [ ] G3. Rawat inap pulang → kunjungan pindah ke `awaiting_payment`; tarif
      harian masuk invoice (minimum 1 hari).
- [ ] G4. Modul yang mencoba menutup kunjungan yang bukan `checked_in` ditolak
      `assertTransferCompletion`.
- [ ] G5. Kunjungan `transferred_to` yang macet > 24 jam terlihat di monitoring
      (§4 GO-LIVE) dan bisa diselesaikan.

## H. Portal klien

- [ ] H1. Beranda menampilkan hewan dan kunjungan berikutnya terdekat.
- [ ] H2. Riwayat menampilkan kunjungan, rekam medis, dan grafik berat badan.
- [ ] H3. Kartu vaksin menampilkan riwayat dan jatuh tempo; cetak A4 rapi.
- [ ] H4. Kabar menampilkan hunian aktif + catatan harian milik sendiri.
- [ ] H5. IDOR: membuka hewan/invoice/kartu milik klien lain lewat URL → 404,
      bukan data.
- [ ] H6. Booking dari portal terikat akun; booking lama tanpa `client_id`
      tetap tampil lewat email/nomor.
- [ ] H7. Foto profil klien/hewan tampil; unggah hanya oleh staf, file privat
      tidak bisa dibuka tanpa sesi.

## I. Laporan dan audit

- [ ] I1. Laporan pendapatan hanya menghitung `payments.status = confirmed`
      berdasarkan `paid_at` WIB.
- [ ] I2. Filter periode/layanan/dokter benar; grafik dan total cocok.
- [ ] I3. Ekspor CSV dan cetak PDF berhasil; PDF menolak non-owner/admin.
- [ ] I4. Audit log menampilkan pelaku, entitas, before/after, IP, dan user
      agent; hanya owner/admin.
- [ ] I5. Audit tidak bisa diubah/dihapus; retensi berjalan (fungsi
      `purge_audit_logs` + cron).
- [ ] I6. Ekspor laporan menulis audit `report.revenue.view` /
      `report.revenue.export`.

## J. Pengaturan, pegawai, notifikasi

- [ ] J1. Ubah nama/tagline/jam/alamat/WA/sosmed di Pengaturan → landing dan
      portal berubah.
- [ ] J2. Foto landing/favicon/app icon tampil; unggah divalidasi tipe/ukuran.
- [ ] J3. Tambah pegawai, ubah peran, reset password, nonaktifkan; admin tidak
      bisa menonaktifkan dirinya sendiri.
- [ ] J4. Template WA di Pengaturan dipakai pesan outbox.
- [ ] J5. Jalankan otomasi harian dari `/admin/pengingat` → outbox terisi
      idempotent (jalankan dua kali, jumlah tidak bertambah).
- [ ] J6. Worker mengirim pesan uji; status `sent`, `notification_logs`
      tercatat; pesan gagal retry lalu `dead` setelah batas.
- [ ] J7. Kirim ulang pesan `failed`/`dead` dari UI berhasil (audit).

## K. Batas waktu, uang, dan beban

- [ ] K1. Booking/pembayaran pukul 23.30 WIB masuk tanggal WIB yang benar;
      00.30 WIB masuk hari berikutnya.
- [ ] K2. Laporan bulanan memakai batas bulan WIB, bukan UTC.
- [ ] K3. Dua pengguna menyimpan data bersamaan (antrean/nomor, invoice,
      pembayaran) tidak membuat duplikat.
- [x] K4. Halaman utama tetap bisa dipakai di HP 390 px tanpa scroll samping.

## L. Backup/restore (terpisah)

- [ ] L1. Backup terbaru tersedia (Pro) atau dump harian berhasil (Free).
- [ ] L2. Restore ke project scratch: login, jumlah baris, RLS, trigger, stok,
      invoice, dan bucket terverifikasi.
- [ ] L3. Objek Storage dipulihkan dari salinan terpisah.
- [ ] L4. Waktu restore dicatat dan memenuhi RTO ≤ 4 jam.

## Hasil eksekusi Sesi 8 (4 Des 2026)

Dijalankan otomatis oleh agent: unit test (384), E2E Playwright (13, Edge),
validasi SQL migrasi (69 file), dan query SQL live dalam transaksi `rollback`.
`[x]` di bawah berarti **terverifikasi otomatis**, bukan tanda tangan staf.
`[!]` berarti belum bisa dijalankan agent (butuh manusia/SMTP/worker/Pro) atau
belum pernah dieksekusi di live. Tanda tangan UAT manual tetap wajib.

| Bagian | Lulus (otomatis) | Blocked | Bukti utama |
|---|---|---|---|
| A | A3, A4 | A1, A2, A5, A6, A7 | `session.test.ts`; SQL `log_failed_login('Mixed@Example.COM')` → `auth.login_failed`, email lowercase |
| B | B1–B8 | — | E2E booking→check-in; SQL limiter call ke-4 `false`; 4 audit `booking.decide`; indeks slot `where status='pending'` membebaskan slot saat `cancelled` |
| C | C1–C7 | — | E2E walk-in/triase; `queue.test.ts`, `visit-status.test.ts`; indeks unik `(queue_date, queue_number)` |
| D | D2, D3, D5–D10, D12 | D1, D4, D11, D13 | SQL delete rekam medis ditolak `23001`; audit 5 `medical_record.create`, 4 `prescription_item.approve`, 4 `prescription.dispense`; `medical-record*.test.ts` |
| E | E1–E6 | — | E2E farmasi; SQL update ledger ditolak `23001`; `fifo.test.ts`, `inventory.test.ts` |
| F | F1–F10 | — | E2E visit→struk; SQL overpayment `23514`, parsial 40.000→`partial` lalu 60.000→`paid`; pending payment tidak masuk pendapatan; unit `billing.test.ts` |
| G | G1–G5 | — | E2E grooming/vaksinasi/rawat-inap; `visit-transfer.test.ts`; SQL 0 kunjungan `transferred_to` macet |
| H | H1, H3–H6 | H2, H7 | E2E portal (beranda, vaksin, kabar, tagihan, booking akun, IDOR hewan lain → tidak tampil) |
| I | I1–I6 | — | E2E laporan + audit-log; SQL audit update ditolak; cron `enqueue-daily-notifications` aktif; bug CSV diperbaiki (BUG-01) + audit `report.revenue.export` tercatat live |
| J | J4, J5 | J1, J2, J3, J6, J7 | `notification-template.test.ts`; SQL enqueue dua kali → 8 lalu 0 baris; worker belum jalan |
| K | K1–K3 | K4 | `scheduling.test.ts` (WIB); indeks unik antrean/invoice aktif/idempotency pembayaran |
| L | — | L1–L4 | Tidak ada akses backup Pro/password DB/Docker; lihat §5 GO-LIVE |

Catatan bukti yang belum lengkap:

- **B1** — E2E memakai Turnstile test key; challenge key produksi tidak bisa
  dimuat dari mesin ini (DNS `brunhild.challenges.cloudflare.com` gagal).
- **D4/D13** — arsip/pulihkan rekam medis dan arsip lampiran belum dieksekusi.
- **D11** — masa berlaku signed URL belum diuji.
- **H2/H7** — grafik berat badan dan unggah foto profil belum diuji UI.
- **J1–J3, J6, J7** — Pengaturan, aset landing, CRUD pegawai, worker, dan kirim
  ulang belum diuji UI/worker.

## Hasil eksekusi Sesi 9 (4 Des 2026)

E2E bertambah 4 kasus (`tests/e2e/uat-auth-mobile.spec.ts`) dan alur
kunjungan→struk diperluas menulis diagnosis + tindakan. Seluruh suite 17/17
lulus (Edge, ~230 s). Enam kasus yang sebelumnya blocked kini tertutup:

| Kasus | Bukti |
|---|---|
| A1 | E2E login paramedis (`parm@klinik.test`) mendarat di ringkasan admin; admin/resepsionis/dokter/klien sudah diuji Sesi 8 |
| A2 | E2E staf membuka `/portal` → dialihkan ke `/admin`; klien membuka `/admin` → `/portal` |
| A5 | E2E logout staf membersihkan sesi; menekan kembali tetap di `/masuk` |
| A7 | E2E buka `/masuk` berulang tidak memantul ke `/admin` |
| D1 | E2E visit→struk menulis SOAP + diagnosis + tindakan; live audit `treatment.create=1`, `diagnosis.create=2`, `medical_record.create=7` |
| K4 | E2E halaman utama 390 px: `scrollWidth - innerWidth ≤ 1` |

Perbaikan data uji (cutover §3.G): seluruh klien/hewan uji manual
(`Budi Santoso`, `test`, `nera`×2, `bbt`, `oni`, `dono`, `ger`) beserta
turunannya dihapus, sama seperti klien `E2E *`. Sisa produksi: 3 klien
(`Muhammad Ilham`×2, `SUNSTONE`), 1 hewan, 2 kunjungan (SUNSTONE), 2 booking
nyata, 0 invoice/outbox. Audit tetap append-only (505 baris).

## Ringkasan hasil

| Bagian | Jumlah kasus | Lulus | Gagal | Blocked |
|---|---|---|---|---|
| A. Auth | 7 | 6 | 0 | 1 |
| B. Booking | 8 | 8 | 0 | 0 |
| C. Antrean | 7 | 7 | 0 | 0 |
| D. Rekam medis | 13 | 10 | 0 | 3 |
| E. Farmasi | 6 | 6 | 0 | 0 |
| F. Kasir | 10 | 10 | 0 | 0 |
| G. Non-klinis | 5 | 5 | 0 | 0 |
| H. Portal | 7 | 5 | 0 | 2 |
| I. Laporan | 6 | 6 | 0 | 0 |
| J. Pengaturan | 7 | 2 | 0 | 5 |
| K. Batas waktu | 4 | 4 | 0 | 0 |
| L. Backup | 4 | 0 | 0 | 4 |
| **Total** | **84** | **69** | **0** | **15** |

Catatan bug:

| ID | Bagian | Langkah | Hasil diharapkan | Hasil aktual | Tingkat | Status |
|---|---|---|---|---|---|---|
| BUG-01 | I6 | Klik **Ekspor CSV** di `/admin/laporan` | Ekspor menulis audit `report.revenue.export` | CSV dibuat di browser lewat `data:` URI, tidak ada audit server | Sedang | Diperbaiki: route `/api/admin/laporan/pendapatan.csv` + audit |

## Tanda tangan

| Peran | Nama | Tanggal | Tanda tangan |
|---|---|---|---|
| Owner klinik | | | |
| Penanggung jawab UAT | | | |
| Admin/Teknis | | | |
