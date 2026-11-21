# ADR 0008 — Rekam medis append-only, stok lewat ledger

- Status: **Diterima**
- Tanggal: 2026-11-20

## Konteks

Dua jenis data di sistem ini tidak boleh "diperbaiki diam-diam":

1. **Rekam medis** — harus bisa dipertanggungjawabkan secara hukum dan klinis.
   Menghapus atau menimpa catatan lama menghilangkan jejak pengambilan keputusan.
2. **Stok obat** — selisih stok adalah sumber kebocoran biaya. Jika stok diubah
   dengan `UPDATE`, tidak ada cara menjelaskan kenapa angkanya berubah.

## Keputusan

### Rekam medis

1. `medical_records` tidak pernah di-`UPDATE` atau `DELETE`. Trigger menolak keduanya.
2. Koreksi dilakukan dengan **membuat baris baru** yang menunjuk baris lama lewat
   `supersedes_id`. Baris lama ditandai `superseded_at` oleh trigger pada baris baru
   (bukan diubah manual).
3. Setiap baris mencatat `author_id` dan waktu. Tidak ada rekam medis tanpa penulis.

### Stok

1. `drug_batches` hanya mencatat `quantity_received` — jumlah yang pernah masuk.
2. Satu-satunya cara stok berubah adalah menulis baris di `stock_movements`:
   `in`, `out`, `adjustment`, `expired`, `disposal`, `return`.
3. Stok berjalan **dihitung** dari ledger (view `v_batch_remaining`), bukan disimpan
   sebagai kolom yang bisa melenceng.
4. `stock_movements` append-only; koreksi = baris baru dengan tanda berlawanan, bukan
   edit baris lama.

## Konsekuensi

**Positif**

- Jejak audit lengkap untuk pertanyaan "kenapa stoknya beda?" dan "siapa mengubah
  diagnosis?".
- Tidak ada bug klasik stok minus akibat dua penulisan bersamaan — penulisan adalah
  insert, dan validasi ketersediaan dilakukan dalam transaksi.
- Data bisa dipakai untuk analisis pemakaian obat per periode.

**Negatif**

- Menghitung stok dari ledger lebih lambat daripada membaca satu kolom. Mitigasi:
  index pada `(batch_id)` dan view ter-materialisasi bila volume sudah besar.
- UI tidak bisa sekadar "edit jumlah"; harus menyediakan form penyesuaian yang jelas
  (alasan wajib diisi).
- Rekam medis yang salah ketik tetap terlihat di riwayat (dengan penanda
  "digantikan"). Ini disengaja.

## Aturan implementasi

- Trigger `prevent_mutation()` dipasang pada `medical_records`, `stock_movements`,
  `audit_logs`, dan `notification_logs`.
- Penyesuaian stok wajib menyertakan `reason` (tidak boleh kosong).
- Tidak ada endpoint "hapus rekam medis". Yang ada: "buat revisi".
