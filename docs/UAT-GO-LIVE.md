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

- [ ] A1. Login 4 peran staf + 1 klien berhasil dan mendarat di halaman yang
      benar (`/admin` vs `/portal`).
- [ ] A2. Klien membuka `/admin` → dipulangkan ke `/portal`; staf membuka
      `/portal` → diarahkan ke `/admin` atau mendapat penjelasan.
- [ ] A3. Akun staf `active = false` tidak bisa masuk (ditolak, bukan halaman
      kosong).
- [ ] A4. Login gagal menulis audit `auth.login_failed` dengan email
      di-lowercase; password tidak pernah masuk log.
- [ ] A5. Logout staf dan klien menghapus sesi; tombol kembali tidak membuka
      halaman terproteksi.
- [ ] A6. Daftar akun klien dengan email nyata → email konfirmasi → masuk
      portal. Email sudah terdaftar dan password lemah mendapat pesan aman.
- [ ] A7. Halaman `/masuk` tidak memantulkan user bolak-balik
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

- [ ] D1. Dokter menulis SOAP + diagnosis + tindakan; audit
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
- [ ] K4. Halaman utama tetap bisa dipakai di HP 390 px tanpa scroll samping.

## L. Backup/restore (terpisah)

- [ ] L1. Backup terbaru tersedia (Pro) atau dump harian berhasil (Free).
- [ ] L2. Restore ke project scratch: login, jumlah baris, RLS, trigger, stok,
      invoice, dan bucket terverifikasi.
- [ ] L3. Objek Storage dipulihkan dari salinan terpisah.
- [ ] L4. Waktu restore dicatat dan memenuhi RTO ≤ 4 jam.

## Ringkasan hasil

| Bagian | Jumlah kasus | Lulus | Gagal | Blocked |
|---|---|---|---|---|
| A. Auth | 7 | | | |
| B. Booking | 8 | | | |
| C. Antrean | 7 | | | |
| D. Rekam medis | 13 | | | |
| E. Farmasi | 6 | | | |
| F. Kasir | 10 | | | |
| G. Non-klinis | 5 | | | |
| H. Portal | 7 | | | |
| I. Laporan | 6 | | | |
| J. Pengaturan | 7 | | | |
| K. Batas waktu | 4 | | | |
| L. Backup | 4 | | | |
| **Total** | **84** | | | |

Catatan bug:

| ID | Bagian | Langkah | Hasil diharapkan | Hasil aktual | Tingkat | Status |
|---|---|---|---|---|---|---|
| | | | | | | |

## Tanda tangan

| Peran | Nama | Tanggal | Tanda tangan |
|---|---|---|---|
| Owner klinik | | | |
| Penanggung jawab UAT | | | |
| Admin/Teknis | | | |
