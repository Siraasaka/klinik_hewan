# Audit & Backend Klinik Hewan

> 29 Nov 2026 · Aren
> Isi: perbaikan login, fitur yang belum nyambung database, dan rapikan database.

---

## ⚠️ Baca dulu sebelum merge

1. **Nama tabel di database udah berubah** (migrasi 0054, udah terpasang di DB live). Kode lama yang masih pakai `owners` / `owner_id` bakal error. Branch lain harus di-rebase ke PR ini.
2. **Tambahkan env di Vercel:** `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API Keys → Secret key). Tanpa ini fitur undang pegawai gak jalan.
3. Semua migrasi **0048–0055 udah terpasang** di Supabase. Gak perlu dijalanin lagi.

---

## 1. Login & akun

| Sebelum | Sekarang |
|---|---|
| Daftar gagal ("Pendaftaran gagal") | ✅ Form ngecek aturan sandi Supabase (huruf kecil + besar + angka), pesan errornya jelas |
| Akun langsung aktif tanpa cek email | ✅ **Wajib verifikasi email** dulu sebelum bisa masuk |
| Gak ada lupa sandi | ✅ Tombol **Lupa sandi?** → email → buat sandi baru |
| Email dikirim Resend (gagal, butuh domain) | ✅ Dikirim lewat **Gmail `klnikhwn@gmail.com`** |
| Template email bahasa Inggris | ✅ Bahasa Indonesia, link-nya bisa dibuka di perangkat mana aja |
| Akun klien yang belum tertaut → layar kedip terus | ✅ Diarahkan ke halaman **"Akun belum tertaut"** |
| Tombol kembali sejajar logo | ✅ Pindah ke pojok kiri atas |

Alur link email: `/auth/callback` → verifikasi → `/masuk` (daftar) atau `/masuk/sandi-baru` (lupa sandi / undangan).

---

## 2. Fitur yang sekarang nyambung database

| Fitur | Bisa ngapain |
|---|---|
| **Pegawai** | Admin undang pegawai (cukup **nama, peran, email**). Pegawai dapat email, klik **Gabung**, bikin sandi, langsung masuk. Status "Belum gabung", kirim ulang undangan, kirim email ubah sandi, ubah data, nonaktifkan. |
| **Pengaturan → Profil** | Nama, alamat, WA, jam buka, sosmed, gambar (Storage). Landing langsung ikut berubah. |
| **Pengaturan → Layanan & tarif** | Tambah/ubah layanan, atur tarif (riwayat tarif tersimpan), aktif/nonaktif. |
| **Pengaturan → Template WA** | Ubah isi pesan pengingat. |
| **Pengingat** | Daftar pesan + status, kirim ulang yang gagal, tombol "Jalankan sekarang". |
| **Portal → Akun** | Klien ubah nama/WA/alamat dan tambah hewan sendiri. |

---

## 3. Database dirapikan

**Istilah:** pemilik hewan = **klien**. Peran `owner` dihapus, pemegang kendali cukup **admin**.

| Dulu | Sekarang |
|---|---|
| `owners` | `clients` |
| `owner_users` | `client_users` |
| `owner_id` (pets, visits, invoices) | `client_id` |
| `booking_requests.owner_name` | `client_name` |
| peran staf `owner` | dihapus → `admin` |
| `link_owner_portal()` | `link_client_portal()` |

**Lihat semua akun + jenisnya:** Supabase → Table Editor → view **`v_akun`** (Admin / Dokter / Resepsionis / Paramedis / Klien). Cuma bisa dibuka dari dashboard.

**Cara web bedain akun:** ada di tabel `staff` → pegawai (kolom `role`); ada di `client_users` → klien; gak ada di dua-duanya → klien belum tertaut.

### Migrasi

| File | Isi |
|---|---|
| `0048` | Klien boleh tambah hewan sendiri |
| `0049` | Pengingat pakai template, kirim ulang, jalankan manual |
| `0051` | Kolom profil klinik + bucket gambar `clinic-assets` |
| `0052` | Kolom `staff.email` |
| `0053` | View `v_akun` |
| `0054` | Rename owner → client + hapus peran owner |
| `0055` | Rapikan pesan error, pindah `pg_trgm` ke schema `extensions` |

Tiap migrasi diuji dulu di DB live pakai `ROLLBACK`, baru dipasang.

---

## 4. Perbaikan lain

- **Antrean:** tombol "Panggil" ketutup di kotak "Tanda vital". Sekarang tulisannya "Isi tanda vital & panggil".
- **Rekam medis:** pasien yang baru check-in dapat tautan "Isi tanda vital dulu". Detail kunjungan dimuat paralel, jadi lebih cepat.
- **Kasir / Rekam medis:** tanggal `2026-11-29` jadi "29 November 2026".
- **Sesi:** login gak hilang lagi di `/masuk` & `/booking` setelah idle > 1 jam.

---

## 5. Setting Supabase yang udah dipasang

| Setting | Nilai |
|---|---|
| Confirm email | **Nyala** |
| SMTP | `smtp.gmail.com:465`, pengirim "Klinik Hewan" `<klnikhwn@gmail.com>` |
| Redirect URLs | ditambah `http://localhost:3000/**`, `https://ilhamaren.web.id/**`, `https://www.ilhamaren.web.id/**` |
| Template email | Verifikasi, Ubah sandi, Undangan (Bahasa Indonesia) |

Batas Gmail gratis: ±500 email/hari.

---

## 6. Belum dikerjakan (ditunda)

| Hal | Status |
|---|---|
| **WhatsApp otomatis** | Worker `wa-worker/` (open-wa) udah ditulis, **belum dijalankan**. Jadwal harian (pg_cron) sengaja dimatikan. |
| **QRIS / bayar online** | Belum. Sekarang masih tunai/transfer/QRIS manual lewat kasir. |
| **Cek sandi bocor** | Cuma ada di Supabase paket Pro. |
| **Triase wajib 5 angka** | Saran: cukup berat badan untuk grooming/vaksin. Aturan klinis, belum diubah. |

---

## 7. Cara tes cepat

```bash
npm run check          # typecheck + lint + 328 test
npx next build && npx next start -p 3000
```

| Tes | Hasil yang diharapkan |
|---|---|
| Daftar akun baru | Email verifikasi masuk → klik → "Email terverifikasi" → bisa masuk |
| Masuk → Lupa sandi? | Email ubah sandi → buat sandi baru → masuk |
| Admin → Pegawai → Tambah pegawai | Email undangan → Gabung → buat sandi → masuk dashboard |
| Admin → Pengaturan → Profil → Simpan | Landing ikut berubah |
| Klien → Akun → Tambah hewan | Hewan muncul di daftar |

---

## 8. Keamanan

- `.env.local` (berisi secret key) **gak ikut di-commit**.
- Hapus token akses Supabase (`sbp_…`) yang dipakai buat setup di **Account → Access Tokens** kalau udah gak dipakai.
- 6 view `SECURITY DEFINER` dan beberapa fungsi yang dikasih peringatan Advisor memang disengaja (buat booking publik). Udah dikasih keterangan di DB.
