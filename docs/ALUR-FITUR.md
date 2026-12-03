# Alur Fitur Klinik Hewan

Panduan singkat untuk pengguna web: siapa bisa apa, dan langkah apa yang harus
dilakukan. Petunjuk teknis (skema, RLS, migration) ada di `docs/` lainnya.

> **Pasien adalah hewan, bukan pemilik.** Satu pemilik bisa punya banyak hewan.
> Semua riwayat medis menempel ke hewan.

## Pengunjung (tanpa akun)

1. Buka landing `/` — nama klinik, tagline, jam buka, alamat, dan kontak berasal
   dari menu **Pengaturan** staf.
2. Klik **Booking** → pilih tanggal dan jam yang kosong → isi nama, WhatsApp,
   email, dan data hewan → kirim.
3. Klinik mengonfirmasi lewat WhatsApp. Datang sesuai jadwal atau langsung
   tanpa booking (walk-in).

## Klien (portal)

1. Daftar atau masuk di `/masuk`. Bila email sudah pernah didaftarkan klinik,
   akun otomatis tertaut ke data pemilik dan hewannya.
2. **Beranda portal** menampilkan hewan, kunjungan berikutnya, dan pintasan.
3. **Kabar** menampilkan hewan yang sedang dirawat/dititip beserta catatan harian
   (makan, obat, tanda vital). Hanya bisa dibaca, belum ada chat.
4. **Riwayat** berisi kunjungan, rekam medis, dan grafik berat badan.
5. **Kartu vaksin** menampilkan vaksin yang sudah diberikan dan jatuh tempo
   berikutnya.
6. **Tagihan** menampilkan invoice dan status pembayaran (hanya baca).
7. Booking dari portal otomatis terikat ke akun, jadi data pemilik dan hewan
   terisi dan riwayatnya menyatu.

## Staf — alur harian

| Peran | Bisa melakukan |
|---|---|
| Resepsionis | Jadwal, antrean, pasien, vaksinasi, rawat inap, grooming, kasir, pengingat |
| Dokter | Semua klinis: pemeriksaan, rekam medis, resep, farmasi, setujui dosis |
| Paramedis | Triase, tindakan, farmasi/dispense, vaksinasi, rawat inap, grooming |
| Admin | Semua di atas + laporan, pegawai, pengaturan, audit log |

### 1. Jadwal dan antrean

- **Jadwal** mengatur jam praktik dokter dan hari libur. Slot booking publik
  mengikuti jadwal ini.
- **Antrean** menerima walk-in dan check-in booking. Check-in membuat nomor
  antrean; status kunjungan bergerak lewat triase → diperiksa → tindakan.
- Booking yang menunggu keputusan tampil di antrean. Resepsionis bisa menerima
  atau menolak; penerimaan membuat data klien/hewan dan kunjungan sekaligus.

### 2. Pasien

- **Klien** dan **Hewan** bisa dicari, ditambah, dan diubah. Arsip bersifat
  lunak (data tidak dihapus); mengarsipkan klien ikut mengarsipkan hewannya.
- Data hewan mencakup spesies, ras, berat, alergi, dan kondisi kronis. Alergi
  muncul sebagai peringatan saat dokter menulis resep.

### 3. Pemeriksaan dan rekam medis

- **Pemeriksaan** adalah ruang kerja dokter untuk satu kunjungan: tanda vital,
  SOAP, diagnosis, tindakan, resep, dan lampiran.
- Rekam medis tidak bisa dihapus. Koreksi dibuat sebagai versi baru dengan
  catatan perubahan; admin bisa mengarsipkan versi lama.
- Lampiran (PNG/JPEG/WebP/PDF, maks 10 MB) diunggah ke ruang privat. Tautan
  unduh berumur pendek; file tidak bisa dibuka tanpa login staf.
- Dosis hasil hitungan hanya saran. Obat baru masuk resep setelah dokter atau
  admin menyetujui dosis.

### 4. Farmasi

- Resep final di-dispense oleh dokter atau paramedis. Stok berkurang lewat
  pencatatan pemakaian, bukan edit angka stok.
- Batch dipakai urutan FIFO (kedaluwarsa terdekat lebih dulu). Stok rendah dan
  batch hampir kedaluwarsa tampil sebagai peringatan.

### 5. Vaksinasi, rawat inap, grooming

- **Vaksinasi** mencatat vaksin per hewan, menghitung jatuh tempo berikutnya, dan
  menyediakan kartu vaksin siap cetak.
- **Rawat inap** mencatat hunian kandang, tarif harian, dan catatan harian.
  Pemilik melihat ringkasannya di portal **Kabar**.
- **Grooming** menjadwalkan layanan, mengubah status booked → dikerjakan →
  selesai, dan menagih lewat kasir.

### 6. Kasir dan laporan

- **Kasir** membuat invoice dari kunjungan, menambah layanan/obat, mencatat
  pembayaran (tunai/transfer/QRIS), dan mencetak struk.
- Invoice yang sudah lunas ditandai selesai. Invoice tanpa pembayaran bisa
  dibatalkan (void) oleh admin.
- **Laporan** (admin) menampilkan pendapatan dari pembayaran terkonfirmasi,
  filter periode/layanan/dokter, grafik, ekspor CSV, dan cetak PDF.

### 7. Pengaturan, pegawai, audit

- **Pengaturan** mengubah identitas klinik: nama, tagline, jam buka, alamat,
  peta, WhatsApp, sosial media, foto landing, favicon, dan template pesan.
  Perubahan langsung dipakai landing dan portal.
- **Pegawai** menambah akun staf, mengubah peran, mereset sandi, dan
  menonaktifkan akun. Admin tidak bisa menonaktifkan dirinya sendiri.
- **Audit log** mencatat aksi sensitif (kunjungan, rekam medis, resep, stok,
  pembayaran, harga, hak akses) beserta pelaku dan waktu. Log tidak bisa diubah;
  baris lama dibersihkan otomatis setelah masa retensi.

## Notifikasi

Pesan WhatsApp tidak dikirim langsung dari halaman. Aksi menulis ke antrean
notifikasi, lalu worker mengirimkannya. Bila pengiriman gagal, pesan dicoba ulang
dan statusnya tercatat.
