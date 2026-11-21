# ADR 0002 — Satu klinik, tanpa `clinic_id`

- Status: **Diterima**
- Tanggal: 2026-11-20

## Konteks

Blueprint menyebut "klinik hewan" dalam bentuk tunggal. Penggunanya satu lokasi,
satu tim, satu daftar harga. Namun sebagian sistem sejenis (mis. OpenVPM) dirancang
multi-tenant sejak awal.

Multi-tenant menambah `clinic_id` ke hampir setiap tabel, ke setiap query, ke setiap
policy RLS, dan ke setiap test. Biaya itu dibayar di muka untuk kebutuhan yang belum
tentu ada.

## Keputusan

Aplikasi ini **single tenant**. Tidak ada kolom `clinic_id`. Identitas klinik
(nama, alamat, telepon, jam operasional, logo) disimpan sebagai satu baris di
`clinic_settings`.

## Konsekuensi

**Positif**

- Skema dan RLS jauh lebih sederhana; lebih sedikit celah kebocoran data.
- Query lebih pendek, index lebih kecil, onboarding developer lebih cepat.
- Tidak ada risiko "lupa filter clinic_id" — kelas bug paling berbahaya di SaaS.

**Negatif**

- Jika kelak klinik membuka cabang, perlu migrasi: tambah `clinic_id`, backfill,
  ubah policy, ubah semua query.
- Tidak bisa langsung dijual sebagai SaaS multi-klinik.

**Mitigasi**

- Semua akses data lewat lapisan `src/lib/db/` sehingga penambahan `clinic_id`
  nanti terpusat, bukan tersebar di ratusan komponen.
- Jika ekspansi terjadi, jalankan sebagai migrasi terencana dengan ADR baru, bukan
  tambalan.

## Catatan

Keputusan ini diambil sadar oleh pemilik produk, bukan karena keterbatasan teknis.
