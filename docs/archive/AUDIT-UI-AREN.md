# Hasil Audit UI Menyeluruh

Tanggal: 27 Nov 2026 · Branch: `ui/revisi-aren` @ `36b3ecc` · Hanya audit, belum ada yang diperbaiki.

## Cara audit (4 putaran)

| Putaran | Yang dicek |
|---|---|
| 1. Otomatis | 39 halaman × 2 lebar (960 px & 390 px) sebagai publik, admin, dokter, resepsionis, klien. Cek: status halaman, error console, geser ke samping, tombol tanpa nama, input tanpa label, gambar tanpa alt, tombol terlalu kecil, judul `h1`. |
| 2. Visual | Screenshot full-page tiap halaman dilihat satu per satu. |
| 3. Kode | Review perubahan `ui/revisi-aren` (sheet, Pengaturan, Pegawai, sidebar, landing). |
| 4. Hak akses | Dokter & resepsionis membuka `/admin/pengaturan` dan `/admin/pegawai`. |

**Yang lolos:** hak akses benar (dokter/resepsionis dilempar ke Beranda), tidak ada halaman yang bisa digeser ke samping, semua input berlabel, semua tombol punya nama, semua gambar punya alt, `npm run check` hijau.

**Pemilik:** **UI** = bagian kita · **BE** = bagian kawan (backend/data).

---

## Tinggi

| # | Halaman | Masalah | Pemilik |
|---|---|---|---|
| 1 | Jadwal → sheet *Tambah jam praktik* & *Blokir jam libur* | Setelah berhasil simpan **tidak ada pesan apa pun** dan sheet tetap terbuka. Pengguna tidak tahu datanya tersimpan. (Akibat form dipindah ke sheet.) | UI |
| 2 | Semua sheet tambah lain (Antrean, Farmasi, Vaksinasi, Rawat inap, Grooming, item Kasir) | Setelah berhasil, sheet **tidak menutup** dan isian tidak dikosongkan → berisiko tersimpan dua kali. | UI |
| 3 | Portal klien (HP) | Menu bawah **menutupi** tombol *Booking baru* / *Bayar tagihan* di beranda portal. | UI |
| 4 | Jadwal (HP) | Tabel *Permintaan booking* & *Keputusan terakhir* terpotong di kanan; tombol **Konfirmasi/Tolak tidak terlihat** tanpa geser ke samping. | UI |
| 5 | Sidebar admin (tinggi layar 800 px) | **Pegawai & Pengaturan ada di bawah layar**, scrollbar disembunyikan → tidak kelihatan bisa di-scroll. Makin parah sejak judul kategori dibesarkan. | UI |
| 6 | Semua halaman portal | Error `Date.now()` saat prerender (muncul "1 Issue" di mode dev). | BE |

## Sedang

| # | Halaman | Masalah | Pemilik |
|---|---|---|---|
| 7 | Topbar HP di halaman detail | Detail pasien menampilkan judul **"Beranda"**, bukan "Pasien". | UI |
| 8 | Halaman tidak ditemukan (404) | Masih bawaan Next.js: bahasa Inggris, tanpa logo, tanpa tombol kembali. | UI |
| 9 | Tab browser admin & portal | Semua judul tab sama: *"Klinik Hewan · Sistem Terpadu"*. Sulit dibedakan saat banyak tab. | UI |
| 10 | Kasir detail, Laporan, Rekam medis | Teks teknis/Inggris terlihat pengguna: `service`, `prescription_item`, `confirmed`, *"payments.amount, tanpa float"*, *"append-only"*, *"draft → final → dispensed"*, ID kunjungan `20c7b0c7…`. | UI |
| 11 | Beranda admin, Portal | Spesies tampil huruf kecil (**"kucing"**), padahal di tempat lain "Kucing". | UI |
| 12 | Booking publik | Tanggal awal "Hari ini" dipilih walau tidak ada jam kosong. Tombol *Kembali* di kanan atas, beda dengan halaman masuk (kiri). | UI |
| 13 | Rekam medis | Tautan *"Kembali ke daftar antrean"* memakai ikon **kaca pembesar**. | UI |
| 14 | Kasir detail | Tidak ada judul `h1` (nomor invoice bukan heading) — pembaca layar tidak tahu judul halaman. | UI |
| 15 | Pengaturan → Profil (HP) | Kolom link media sosial sangat sempit (±90 px), link tidak terbaca. | UI |
| 16 | Jadwal (HP) | Tiga tombol header menumpuk 2 baris; tiap hari praktik tombol *Nonaktifkan* turun ke baris baru → daftar sangat panjang. | UI |
| 17 | Laporan | Pendapatan Rp 1.176.000, tetapi *Pendapatan per layanan/dokter* bilang "belum ada". | BE |

## Rendah

| # | Halaman | Masalah | Pemilik |
|---|---|---|---|
| 18 | HP: landing, booking, Pengaturan, portal | Area sentuh < 32 px: *Masuk*/*Booking* di header landing, *Petunjuk arah*, *Kembali* (booking), saklar Pengaturan (24 px), *Riwayat* (portal). | UI |
| 19 | Laporan | Mode *Harian* tetap menampilkan kolom *Bulan*. | UI |
| 20 | Seluruh admin | Data uji E2E (*E2E Pet…*, *E2E Owner…*) masih memenuhi daftar. Sudah direncanakan di spec §5A. | BE |
| 21 | Pengaturan & Pegawai | UI contoh memakai `crypto.randomUUID()`, hanya jalan di HTTPS/localhost. Hilang sendiri saat diganti data asli. | BE |

---

## Urutan perbaikan yang disarankan

1. **#1, #2** — sheet tutup otomatis + pesan "Tersimpan" setelah berhasil (satu perubahan di `form-sheet.tsx` + form Jadwal).
2. **#3, #4, #5** — portal menu bawah, tabel Jadwal di HP jadi daftar, sidebar.
3. **#7–#16** — teks, judul, ikon, 404.
4. **#6, #17, #20** — serahkan ke kawan.
