# ADR 0006 — RBAC 5 peran + audit log append-only

- Status: **Diterima**
- Tanggal: 2026-11-20

## Konteks

Data medis dan data uang harus terbatas dan terlacak. Blueprint menyebut 5 peran:

1. **Klien** — pemilik hewan, akses portal.
2. **Resepsionis/Kasir** — booking, check-in, pembayaran.
3. **Dokter hewan** — rekam medis, resep, diagnosis.
4. **Paramedis/Groomer** — triase, grooming, penitipan.
5. **Owner/Admin** — semua + laporan + pengaturan + hak akses.

## Keputusan

1. Peran staf disimpan di `staff.role` dengan `CHECK` pada 4 nilai staf
   (`owner`, `admin`, `receptionist`, `vet`, `paramedic`). Klien **tidak** masuk
   `staff`; mereka adalah baris `owner_users` yang menautkan `auth.users` ke `owners`.
2. Otorisasi berlapis:
   - **RLS** di Postgres sebagai lapisan pertama (wajib).
   - **Server action / route handler** memeriksa peran sebagai lapisan kedua.
   - **UI** hanya menyembunyikan, tidak pernah menjadi satu-satunya kontrol.
3. `audit_logs` mencatat aksi sensitif: perubahan status kunjungan, pembuatan/revisi
   rekam medis, pemberian resep, perubahan stok, pembayaran, perubahan harga,
   perubahan hak akses.
4. `audit_logs` **append-only**: trigger menolak `UPDATE` dan `DELETE`.

## Matriks ringkas

| Aksi | Klien | Resepsionis | Dokter | Paramedis | Owner/Admin |
|---|---|---|---|---|---|
| Lihat hewan sendiri | ✅ | ✅ | ✅ | ✅ | ✅ |
| Lihat semua hewan | ❌ | ✅ | ✅ | ✅ | ✅ |
| Buat booking | ✅ | ✅ | ✅ | ❌ | ✅ |
| Check-in / antrean | ❌ | ✅ | ❌ | ✅ | ✅ |
| Tulis rekam medis | ❌ | ❌ | ✅ | ❌ | ❌ |
| Approve dosis | ❌ | ❌ | ✅ | ❌ | ❌ |
| Proses pembayaran | ❌ (bayar sendiri) | ✅ | ❌ | ❌ | ✅ |
| Ubah harga & pengaturan | ❌ | ❌ | ❌ | ❌ | ✅ |
| Lihat laporan keuangan | ❌ | ❌ | ❌ | ❌ | ✅ |

## Konsekuensi

- Setiap tabel baru **wajib** punya `ENABLE ROW LEVEL SECURITY` + policy sebelum
  dianggap selesai.
- Admin/owner tidak otomatis boleh menulis rekam medis — hanya dokter. Ini batas
  medis, bukan batas teknis.
- Audit log bisa tumbuh cepat; perlu retensi/arsip setelah 2 tahun (dijadwalkan M4).
