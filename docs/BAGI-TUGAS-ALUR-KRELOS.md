# Bagi tugas: samakan alur dengan Krelos

Sumber: video klien 12 Des 2026 (transkrip, bukan ditonton ulang). Tujuan: alur
rekam medis web ini terasa seperti Krelos yang dipakai klinik sekarang.

## Sudah ada, jangan dibangun ulang

- Cari pasien by nama klien / nama hewan / nomor HP (`v_patient_directory`).
- Riwayat berat + grafik (`pet_weights`, WeightChart), berat dari triase.
- Rekam medis + lampiran foto/PDF + nomor RM per kunjungan (0074).
- Nama pengganti di invoice (`invoice_items.label`, 0070/0071).
- Item manual / jual obat di invoice (0072).
- Tanggal kontrol (`follow_up_on` di SOAP).
- Rawat inap, vaksinasi, kasir, pengingat.

Diagnosis: Krelos bisa edit/hapus. Kita sudah pakai versi + arsip (PR #12).
Tetap pakai itu kecuali klien minta hapus beneran.

## Aren (~65%)

1. Beranda = agenda per tanggal + jumlah pasien.
   - Warna per layanan, diatur di Pengaturan (konsul hijau, vaksin kuning, operasi oranye).
   - Garis warna isi putih = booking, warna penuh = sudah datang,
     ceklis = selesai, bendera = rawat inap.
2. Halaman kunjungan satu layar:
   - Tombol Mulai / Selesai.
   - Berat (+ buka riwayat), suhu, catatan (temuan, gejala, saran obat, keterangan), lampiran (klik = pratinjau/unduh).
   - Kolom "pesan untuk resepsionis".
   - Panel kanan: info pemilik, hewan lain milik pemilik, riwayat kunjungan (bisa diklik).
3. Booking lanjutan dari kunjungan: pilih hewan, layanan, tanggal, alasan kunjungan
   (dasar reminder), catatan (mis. "kucing galak"), nomor HP bisa diklik ke WA.
4. Invoice:
   - Mode cetak Ringkas (struk/HP) dan A4.
   - Instruksi pembayaran bisa diedit di Pengaturan.
   - Tombol Bayar langsung dari invoice (cash, QRIS, debit, transfer) + tanggal + catatan.

Migrasi Aren: nomor 0075–0079.

## Ikhwan (~35%)

1. Klien baru cepat:
   - Nama belakang tidak wajib, gelar dihapus dari form.
   - Nomor HP: ketik 08 otomatis jadi 62.
   - Kolom hewan: "Moza, Mocha, Mochi" langsung jadi 3 hewan.
   - Detail tiap hewan (kucing/anjing/eksotis, ras, kelamin, kebiri, tgl lahir, warna, foto) diisi belakangan lewat "edit hewan".
2. Keranjang pasien di kunjungan:
   - Tambah tindakan/obat/vaksin/produk dari katalog, atau ketik nama + harga manual.
   - Opsi gratiskan (Rp 0).
   - Isi keranjang jadi item invoice (pakai `label` yang sudah ada untuk nama pengganti).

Migrasi Ikhwan: nomor 0080–0084.

## Biar tidak tabrakan

- Halaman kunjungan: Aren buat kerangka + panel, Ikhwan isi bagian keranjang
  sebagai komponen sendiri (`visit-cart.tsx`), Aren tinggal pasang.
- Pengaturan: semua tab baru (warna layanan, instruksi pembayaran) dipegang Aren.
- Invoice: Ikhwan cukup pastikan isi keranjang masuk jadi item invoice; tampilan cetak + bayar dipegang Aren.
- Branch masing-masing dari `ui/redesign-produksi`, PR terpisah.

## Tanya klien dulu

- Tanda tangan surat (persetujuan tindakan?) mau seperti apa.
- Diagnosis harus bisa dihapus beneran, atau cukup diarsip?
