# Revisi UI (branch `ui/revisi-aren`)

Lanjutan dari `UI-AUDIT-AREN.md`. Basis: `feat/m2-operasional` @ `c03f59b`.
Hanya UI. Tidak ada migrasi, tidak ada perubahan database.

## Landing

- Kartu layanan: stiker ikon miring, ikon besar samar di pojok, naik sedikit saat disorot.
  Di HP ikon di samping teks supaya kartu pendek.
- Hero: foto sementara dari Unsplash (Alexander Mass) di `public/hero-klinik.jpg`.
  Ganti file ini dengan foto klinik asli. Di HP jarak atas foto ditambah.
- Klik menu atas (Layanan, Cara booking, Lokasi, FAQ) menggulir halus
  (`scroll-behavior: smooth` + `data-scroll-behavior="smooth"` di `<html>`).
- FAQ: pertanyaan muncul, lalu indikator "mengetik" ±0,9 detik, baru jawaban.

## Halaman masuk

- Kartu kanan: maskot kucing di tengah + kartu kecil (Kartu vaksin, Jadwal kontrol,
  Tagihan), muncul sekali saat dibuka.
- Tombol kembali ke beranda: tombol panah di sebelah logo.

## Admin

- Sidebar lebih lebar (240 → 272 px). Judul kategori putih tebal huruf kapital.
- Semua tombol tambah membuka form dari kanan (`src/components/form-sheet.tsx`),
  tidak lagi melompat ke form di bawah halaman:
  Antrean, Pasien, detail pemilik (hewan, alergi, kondisi, ubah data), Jadwal
  (jam praktik, jam libur), Farmasi (terima stok, penyesuaian, batas minimum),
  Vaksinasi, Rawat inap, Grooming, detail invoice (tambah item).
  Form SOAP/diagnosis/resep di Rekam medis sengaja tetap di halaman.
- Farmasi: filter bagian tidak lagi melayang saat di-scroll.

## Baru: Pengaturan & Pegawai (UI saja, data contoh)

| Halaman | Isi |
|---|---|
| `/admin/pengaturan?tab=profil` | Identitas, kontak, jam buka per hari, media sosial, gambar (landing, logo, favicon, icon aplikasi), teks struk. Satu tombol simpan. |
| `/admin/pengaturan?tab=layanan` | Tabel layanan, peringatan "belum bertarif", sheet tarif (baris baru + riwayat), sheet tambah/ubah layanan. |
| `/admin/pengaturan?tab=template` | Editor template WA. Admin melihat `[Nama pemilik]`; disimpan sebagai `{{owner_name}}`. Pratinjau gelembung WA. |
| `/admin/pegawai` | Daftar pegawai, tambah pegawai (pilih peran, gelar hanya dokter), password sementara tampil sekali + salin, ubah, reset password, nonaktifkan. |

Owner/Admin saja. Owner ditampilkan sebagai "Admin" (spec §4.6).

## Untuk backend (kawan)

- **Data masih contoh.** `src/app/admin/pengaturan/dummy.ts` dan
  `src/app/admin/pegawai/dummy.ts` — bentuknya mengikuti
  `docs/SPEC/pengaturan-dan-manajemen-akun.md`. Ganti dengan query.
- Simpan hanya mengubah state di browser; hilang saat refresh. Semua titik
  sambung ditandai `TODO(backend)`.
- Password sementara di Pegawai sekarang dibuat di browser (contoh). Di produksi
  wajib dibuat di server (spec §4.3).
- **File milikmu yang ikut diubah:**
  - `src/lib/nav.ts`: Pengaturan tidak lagi `soon`, tambah menu Pegawai (ikon `staff`).
  - `src/components/app-sidebar.tsx`: ikon `UserCog` untuk Pegawai, gaya judul kategori.

## Verifikasi

`npm run check` hijau. Dicek manual di lebar 960 px dan 390 px (HP).
