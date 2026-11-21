# ADR 0007 — Uang sebagai bilangan bulat rupiah

- Status: **Diterima**
- Tanggal: 2026-11-20

## Konteks

Kesalahan klasik pada aplikasi keuangan: menyimpan uang sebagai `float`/`double`.
`0.1 + 0.2 ≠ 0.3` menghasilkan selisih satu sen yang menumpuk dan membuat laporan
tidak cocok.

Rupiah tidak memakai sen dalam praktik klinik. Harga layanan, obat, dan pembayaran
selalu bilangan bulat.

## Keputusan

1. Semua nominal disimpan sebagai **`bigint`** di Postgres, dengan `CHECK (>= 0)`.
2. Di TypeScript, nominal adalah `number` yang **wajib** bilangan bulat. Semua
   operasi lewat `src/lib/domain/money.ts` (`toRupiah`, `computeInvoiceTotals`,
   `outstanding`).
3. Tidak ada konversi ke float di mana pun. Pembagian (mis. pajak) dibulatkan sekali
   di akhir dengan `Math.round`.
4. `invoice_items` menyimpan **snapshot** harga saat transaksi. Perubahan harga
   layanan tidak boleh mengubah invoice lama.
5. Format tampilan memakai `Intl.NumberFormat("id-ID")` + `tabular-nums`.

## Konsekuensi

**Positif**

- Tidak ada drift pembulatan.
- Laporan bisa dijumlahkan langsung di SQL (`SUM`) tanpa kehilangan presisi.
- Snapshot harga membuat audit dan sengketa bisa diselesaikan.

**Negatif**

- Butuh disiplin: setiap input dari form harus divalidasi sebagai integer.
- Tidak bisa merepresentasikan pecahan rupiah bila suatu saat dibutuhkan
  (kemungkinan sangat kecil).

## Aturan implementasi

- Kolom uang di SQL: `bigint NOT NULL DEFAULT 0 CHECK (x >= 0)`.
- Jangan pernah `parseFloat` untuk nominal; pakai `Number.parseInt` + validasi.
- Diskon tidak boleh melebihi subtotal — divalidasi di domain dan di database
  (`CHECK (discount <= subtotal)`).
