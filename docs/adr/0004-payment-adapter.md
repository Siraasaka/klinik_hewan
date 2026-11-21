# ADR 0004 — Pembayaran lewat adapter, mulai dari manual & QRIS statis

- Status: **Diterima**
- Tanggal: 2026-11-20

## Konteks

Klinik butuh menerima tunai, transfer, dan QRIS. Payment gateway (Midtrans, Xendit)
memberi otomatisasi rekonsiliasi, tetapi menambah biaya transaksi, proses onboarding,
dan ketergantungan vendor. Pada tahap awal, volume transaksi kecil dan kasir masih
bisa mencocokkan mutasi rekening secara manual.

## Keputusan

1. Semua pembayaran lewat interface `PaymentProvider`
   (`src/lib/providers/types.ts`).
2. Provider pertama:
   - `manual` — tunai/transfer, dikonfirmasi kasir di aplikasi. **Default.**
   - `qris-static` — satu gambar QRIS milik klinik, nominal diketik klien.
3. Gateway (Midtrans/Xendit) ditambahkan nanti sebagai adapter baru tanpa mengubah
   fitur kasir, invoice, atau laporan.
4. Sumber kebenaran status pembayaran adalah tabel `payments` milik kita, bukan
   provider. Provider hanya memberi sinyal.
5. Webhook (saat gateway dipakai) masuk lewat `webhook_events` dengan
   `provider_event_id` unik → idempotent.
6. Setiap permintaan charge membawa `idempotency_key` unik untuk mencegah tagihan ganda.

## Konsekuensi

**Positif**

- Bisa go-live tanpa akun gateway.
- Tidak ada biaya transaksi selama volume masih kecil.
- Migrasi ke gateway = satu adapter + satu env, bukan refactor kasir.

**Negatif**

- Rekonsiliasi manual: kasir harus mencocokkan mutasi bank dengan invoice.
- Risiko human error (salah tandai lunas). Mitigasi: aksi "tandai lunas" tercatat di
  `audit_logs` beserta siapa yang melakukannya.
- QRIS statis tidak memberi tahu nominal yang dibayar.

## Aturan implementasi

- Nominal selalu integer rupiah (lihat ADR 0007).
- `payments.status`: `pending → confirmed | failed | refunded`.
- Invoice tidak boleh `paid` bila `sum(payments.confirmed) < total`.
- Pembatalan pembayaran tidak menghapus baris; dibuat baris baru bertipe refund.
