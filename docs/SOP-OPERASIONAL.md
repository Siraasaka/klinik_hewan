# SOP Operasional — Klinik Hewan

Standar operasi harian untuk staf klinik. Semua nama menu mengacu pada UI admin.
Aturan teknis (RLS, migration, uang `bigint`, ledger) ada di `AGENTS.md`; dokumen
ini untuk **pengguna**, bukan pengembang.

Versi: 4 Des 2026 (Sesi 7). Wajib dibacakan dan ditandatangani sebelum go-live.

## 1. Peran dan tanggung jawab

| Peran | Tanggung jawab utama |
|---|---|
| Admin | Pengaturan, pegawai, laporan, audit log, kasir, semua operasional |
| Resepsionis | Jadwal, booking, antrean/check-in, pasien, kasir, pengingat |
| Dokter | Pemeriksaan, SOAP, diagnosis, tindakan, resep, approve dosis, farmasi |
| Paramedis | Triase, tindakan, dispense, vaksinasi, rawat inap, grooming |
| Klien | Portal: riwayat, kartu vaksin, kabar, tagihan (hanya baca) |

Aturan tetap:

1. **Pasien adalah hewan.** Riwayat medis menempel ke hewan, bukan pemilik.
2. **Dosis adalah saran.** Obat baru boleh diserahkan setelah dokter/admin
   menyetujui dosis.
3. **Uang integer rupiah.** Tidak ada angka desimal.
4. **Stok hanya berubah lewat ledger.** Tidak ada edit angka stok langsung.
5. **Rekam medis append-only.** Koreksi = versi baru; tidak ada hapus.
6. **Aksi sensitif diaudit.** Jangan bagikan akun; setiap orang memakai akun
   sendiri.

## 2. Checklist buka dan tutup klinik

Buka:

- [ ] Nyalakan perangkat, pastikan jam `Asia/Jakarta`.
- [ ] Cek worker WhatsApp + antrean notifikasi (`/admin/pengingat`): tidak ada
      `dead`; pesan `pending` lama tidak menumpuk.
- [ ] Cek booking hari ini di `/admin/antrean`; konfirmasi/tolak yang menunggu.
- [ ] Cek stok minimum dan batch kedaluwarsa < 60 hari di `/admin/farmasi`.
- [ ] Cek tagihan belum lunas di `/admin/kasir`.

Tutup:

- [ ] Selesaikan atau batalkan kunjungan yang masih terbuka.
- [ ] Cocokkan kas fisik dengan pembayaran tunai hari ini.
- [ ] Pastikan tidak ada pembayaran `pending` yang belum diverifikasi.
- [ ] Cek kunjungan `transferred_to` yang menggantung; selesaikan modulnya.
- [ ] Ekspor laporan harian bila diperlukan; serahkan uang ke owner.
- [ ] Logout akun di komputer bersama.

## 3. SOP Kasir

1. Buka `/admin/kasir`, cari kunjungan siap ditagih.
2. **Buat invoice** dari kunjungan. Periksa item layanan/tindakan/obat/boarding.
   Baris Rp 0 bertanda "Belum bertarif" — isi harga tindakan sebelum menagih bila
   memang berbayar.
3. Periksa total, diskon, dan pajak. Item terkunci setelah ada pembayaran.
4. Catat pembayaran **hanya setelah uang/transfer/QRIS benar-benar diterima**.
   Metode: tunai, transfer, QRIS. Nominal tidak boleh melebihi sisa.
5. Pembayaran parsial diperbolehkan; invoice menjadi `partial` sampai lunas.
6. Setelah lunas, klik **Selesaikan kunjungan** (`paid → completed`) bila pasien
   sudah pulang. Jangan menutup kunjungan yang masih dilayani.
7. Cetak struk 58/80/A5 dari halaman invoice.
8. **Void invoice** hanya owner/admin dan hanya bila **belum ada pembayaran**.
   Void tidak menghapus riwayat; alasan wajib.
9. **Refund belum didukung aplikasi.** Jangan mengubah status pembayaran manual.
   Eskalasi ke owner; koreksi dilakukan lewat migrasi kompensasi yang direview,
   bukan `DELETE`.

Rekonsiliasi harian:

- Total pembayaran `confirmed` hari ini (WIB) = kas fisik + mutasi bank + QRIS.
- `pending`/`failed`/`refunded` **bukan** pendapatan.
- Selisih dicatat dan dilaporkan ke owner; jangan menutupi dengan pembayaran
  fiktif.

## 4. SOP Stok dan Farmasi

1. **Penerimaan**: `/admin/farmasi` → terima batch (nomor batch, kedaluwarsa,
   jumlah, harga beli). Stok bertambah lewat `stock_movements`.
2. **Dispense**: dari resep final, dokter/paramedis klik **Serahkan Obat**.
   Sistem memotong FIFO batch terdekat kedaluwarsa. Stok kurang = seluruh
   dispense dibatalkan.
3. **Penyesuaian**: hanya untuk barang rusak/hilang/salah catat, wajib alasan.
   Gunakan angka negatif untuk mengurangi. Jangan pernah mengedit angka stok.
4. **Stok opname**: bandingkan hitung fisik dengan `v_batch_remaining`; selisih
   dicatat sebagai penyesuaian dengan alasan "opname <tanggal>".
5. **Kedaluwarsa**: batch < 60 hari diprioritaskan; batch kedaluwarsa tidak boleh
   diberikan. Pisahkan dan catat pemusnahan.
6. **Resep**: dosis disetujui dokter/admin sekali; resep final tidak bisa diubah.
   Alergi aktif memaksa konfirmasi sebelum tindakan/resep.

## 5. SOP Rekam Medis

1. Buka ruang periksa dari antrean/arsip (`/admin/medis`).
2. Isi tanda vital, SOAP, diagnosis, tindakan, resep, dan lampiran.
3. **Jangan menghapus** rekam medis, diagnosis, tindakan, atau lampiran. Koreksi:
   buat versi baru dengan catatan perubahan (`supersedes_id`).
4. Versi lama diarsipkan oleh admin (bukan dihapus); bisa dipulihkan.
5. Lampiran: PNG/JPEG/WebP/PDF maks 10 MB. Tautan unduh berumur pendek; jangan
   menyebarkan tautan ke luar staf.
6. Rekam medis hanya dibaca dokter, paramedis, dan admin. Resepsionis tidak
   berhak membuka isi klinis.
7. Permintaan salinan rekam medis oleh klien diproses owner/admin dengan
   persetujuan tertulis; catat di audit.

## 6. SOP Pembayaran dan Piutang

- Metode aktif: tunai, transfer manual, QRIS statis. Verifikasi mutasi/QRIS
  sebelum menandai lunas.
- QRIS statis menampilkan nominal persis; klien membayar lalu kasir memverifikasi
  dan mencatat pembayaran.
- Tagihan belum lunas ditagih berkala oleh otomasi (hari ke-1, 7, 14, 30), bukan
  setiap hari.
- Gateway dinamis/webhook belum aktif. Jangan menjanjikan pembayaran otomatis.
- Piutang > 30 hari dilaporkan ke owner; keputusan write-off/hapus piutang belum
  ada di aplikasi.

## 7. SOP Notifikasi WhatsApp

- Pesan tidak dikirim langsung dari halaman; semuanya masuk
  `notification_outbox`.
- Worker mengirim tiap menit. Satu consumer saja; jangan menjalankan dua worker
  paralel.
- Status: `pending → processing → sent | failed → dead`.
- **Kirim ulang** pesan `failed`/`dead` dari `/admin/pengingat` setelah penyebab
  diperbaiki (nomor salah, OpenWA putus).
- Jangan broadcast massal; open-wa bukan API resmi dan nomor mudah diblokir.
- Hormati opt-out klien; catat permintaan berhenti di catatan klien.

## 8. SOP Alert dan Insiden

Penerima alert (isi sebelum go-live):

| Saluran | Nama | Nomor/email | Jam |
|---|---|---|---|
| Primer (operasional) | | | |
| Sekunder (teknis) | | | |
| Eskalasi owner | | | |

Ambang dan tindakan ada di `docs/GO-LIVE-M4.3.md` §4. Ringkas:

- Outbox `dead` ≥ 1 atau pending > 20 / > 15 menit → hentikan worker, periksa
  error, jangan hapus outbox.
- Cron tidak sukses 25 jam → jalankan manual dari `/admin/pengingat`, cek
  `cron.job`.
- Backup gagal → eskalasi owner, tunda perubahan skema.
- Dugaan kebocoran data/akun → nonaktifkan akun, putar kredensial, simpan log,
  hubungi owner. Jangan hapus bukti.

Urutan insiden: **hentikan penyebab → simpan bukti → beri tahu → pulihkan →
catat**. Jangan restore database tanpa persetujuan owner.

## 9. SOP Backup, Restore, dan DR

- **Tombol backup di web admin tidak bisa membuat backup penuh.** Aplikasi hanya
  punya kunci anon/user, bukan kredensial database atau Storage; mengekspor tabel
  lewat browser juga tidak menyalin Storage dan tidak restore-ready. Backup tetap
  lewat Dashboard Supabase (Pro) atau `supabase db dump` terjadwal + salinan
  bucket. Yang bisa dibuat di web hanyalah **pengingat** atau **ekspor laporan**,
  bukan cadangan sistem.
- **RPO/RTO:** RPO ≤ 24 jam, RTO ≤ 4 jam.
- **Pro:** backup harian otomatis (7 hari); cek Dashboard → Database → Backups.
  PITR opsional.
- **Free:** tidak ada backup otomatis. Jadwalkan `supabase db dump` harian dari
  mesin dengan Docker; simpan off-site terenkripsi ≥ 30 hari.
- **Storage tidak ikut backup DB.** Cadangkan bucket `medical-attachments`,
  `profile-photos`, dan `clinic-assets` terpisah.
- **Restore drill** tiap kuartal ke project scratch: login, jumlah baris tabel
  inti, RLS, trigger append-only, saldo stok, invoice, dan bucket. Catat durasi.
- **Rollback aplikasi:** Vercel → Deployments → Promote deployment sehat
  sebelumnya. Jangan revert migration; buat migrasi kompensasi.
- Restore produksi hanya dengan persetujuan owner, maintenance window, dan
  pencatatan waktu cutover.

## 10. SOP Deploy dan Perubahan

1. Kerja di branch; `npm run check` + `npm run build` wajib hijau.
2. Migrasi append-only; jangan pakai nomor yang sudah ada (lihat
   `docs/MIGRASI-LIVE.md`).
3. Uji di preview/staging dengan env produksi; jalankan UAT yang terdampak.
4. Deploy produksi di luar jam sibuk; pantau error 30 menit pertama.
5. Setelah deploy: cek login, booking, antrean, kasir, worker, cron.
6. Catat perubahan di `PROGRESS.md` dan serahkan prompt lanjutan.

## 11. SOP Data Pasien dan Privasi

- Akses sesuai peran; jangan memakai akun orang lain.
- Data pasien tidak boleh dikirim lewat WhatsApp pribadi tanpa persetujuan.
- Ekspor laporan/audit disimpan di tempat terbatas; hapus setelah dipakai.
- Audit log hanya menyimpan bulan berjalan. Admin **wajib mengunduh CSV audit**
  sebelum tanggal 1 karena cron `purge-audit-logs` menghapus bulan lalu.
- Permintaan koreksi/hapus data mengikuti kebijakan klinik dan UU PDP; aplikasi
  tidak hard-delete rekam medis.

## 12. Training dan serah terima

- [ ] Semua staf pernah login dan mencoba peran masing-masing.
- [ ] Kasir dilatih pembayaran parsial, void, dan rekonsiliasi.
- [ ] Farmasi dilatih penerimaan, penyesuaian, dan dispense FIFO.
- [ ] Dokter dilatih koreksi rekam medis (versi baru) dan lampiran.
- [ ] Operator dilatih `/admin/pengingat`, kirim ulang, dan eskalasi alert.
- [ ] SOP ini ditandatangani.

| Peran | Nama | Tanggal | Tanda tangan |
|---|---|---|---|
| Owner | | | |
| Admin | | | |
| Resepsionis | | | |
| Dokter | | | |
| Paramedis | | | |
| Operator | | | |
