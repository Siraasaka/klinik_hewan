# Audit & Perbaikan UI (branch `ui/audit-aren`)

Dibuat dari `feat/m2-operasional`. Hanya tampilan & UX. Tidak ada perubahan database, migrasi, atau logika server.
`npm run check` hijau (278 test, 31 SQL valid, 0 error lint).

## Yang berubah

**Landing `/`**
- Ditulis ulang untuk pemilik hewan (bukan istilah teknis). Font bulat Fredoka, kartu layanan pastel.
- Bagian: hero, layanan, cara booking, kunjungi klinik (jam buka, peta Google Maps, alamat, WhatsApp, sosmed, darurat), FAQ kartu chat.
- Animasi pembuka tiap buka/refresh + muncul saat scroll. Mati otomatis bila "kurangi animasi".
- Belum ada foto: slot bertulisan "Foto menyusul".

**Booking `/booking`**
- Pilih tanggal lewat tombol 14 hari, jam lebih besar, form muncul setelah pilih jam.
- Tombol Kembali, nama dokter tidak dobel "drh.", pesan error tidak muncul sebelum memilih.
- Klien yang login: nama, nomor WA, dan daftar hewan terisi otomatis.

**Login `/masuk`**
- Judul netral untuk staf & klien, tab "Daftar pemilik hewan", panel ilustrasi ikon.
- `?tab=daftar` membuka tab daftar.

**Portal klien**
- Responsif: menu atas di laptop, menu bawah di HP.
- Booking diarahkan ke `/booking` (sebelumnya "Belum dibangun"), Akun menampilkan data pemilik & hewan.
- Tagihan: lunas tampil total, belum lunas tampil "Sisa ...". Kartu hewan bisa diklik.

**Admin**
- Sidebar hijau tua selalu tampil mulai tablet (sesuai blueprint), ☰ hanya di HP. Nama, peran, tombol keluar di bawah sidebar.
- Pola semua halaman: daftar di atas, form di bawah, tombol "+ Tambah" di judul melompat ke form.
- Antrean: tabel → kartu (tidak terpotong di HP), satu tombol utama per status, "Batal" selalu terakhir.
- Pasien: baris bisa diklik penuh, form tambah pemilik langsung terbuka.
- Farmasi: menu lompat per bagian, hapus "Hampir kedaluwarsa" (dobel dengan Batch), riwayat 10 baris + "Tampilkan semua".
- Jadwal: dikelompokkan per dokter. Vaksinasi: nama hewan, tanggal Indonesia, label "x hari lagi"/"Terlambat".
- Rawat inap & Grooming: riwayat 5 baris + "Tampilkan semua". Kasir: Siap ditagih → Belum lunas → Invoice.
- Rekam medis: pasien selesai tombolnya "Lihat", bukan "Catat".

**Umum**
- Kontras warna `--warning` dan garis input dinaikkan (WCAG AA). Tombol & input lebih tinggi di HP.
- Satu `<h1>` per halaman, dropdown seragam, scrollbar browser disembunyikan, animasi pindah halaman.

## Perlu ditambah (bagian sistem/admin)

1. **Pengaturan klinik di admin**: tabel untuk alamat, link Maps, nomor WA, daftar sosmed. Sementara datanya di `src/lib/clinic-info.ts` (bentuk data sudah siap, landing tinggal membaca dari tabel).
2. ~~**Beranda admin** masih angka palsu~~ — sudah disambungkan ke data asli (27 Nov 2026): antrean, selesai hari ini, pendapatan hari ini, booking menunggu, vaksin jatuh tempo, batch kedaluwarsa, tagihan belum lunas. Kotak rawat inap/stok menipis/grafik 7 hari belum ada.
3. **Booking dari portal** belum tersambung ke akun klien (tersimpan sebagai teks nama/nomor). Sekarang hanya diisi otomatis di form.
4. **Owner dan Admin** satu orang: gabungkan peran. Owner/Admin belum bisa melihat Rekam medis.
5. Menu "segera": Laporan, Pengingat, Pengaturan.

## Perlu diperhatikan

- **Alamat di `src/lib/clinic-info.ts` masih CONTOH** (Jl. Jenderal Sudirman No. 1, Pekanbaru). Ganti sebelum rilis. Jawaban FAQ di `src/app/page.tsx` juga cek ke klinik.
- **Data uji E2E** memenuhi database (Milo, "E2E: kontrol rutin", dst). Bersihkan sebelum demo.
- `tests/e2e/farmasi.spec.ts` diubah 1 baris: judul "Farmasi" kini `level: 1`. E2E belum dijalankan ulang.
- Form tidak disembunyikan di balik tombol buka-tutup supaya e2e yang mengisi form langsung tetap jalan.
- Dependensi baru: `simple-icons` (logo sosmed).
- `<html>` diberi `suppressHydrationWarning` karena skrip animasi pembuka menambah atribut `data-intro`.
- Next dev kadang menyimpan CSS lama setelah `globals.css` berubah: hapus `.next` lalu jalankan ulang.
- Peringatan `Date.now()` saat prerender di `/portal` (dari sebelumnya) masih ada.
