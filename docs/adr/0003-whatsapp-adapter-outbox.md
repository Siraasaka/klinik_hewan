# ADR 0003 — WhatsApp lewat adapter + outbox, worker terpisah

- Status: **Diterima**
- Tanggal: 2026-11-20

## Konteks

WhatsApp adalah kanal utama komunikasi klinik: konfirmasi booking, pengingat H-1,
kabar rawat inap, pengingat vaksin, tagihan.

Pilihan yang ada:

1. **open-wa** — mengendalikan WhatsApp Web lewat Chromium. Murah, tidak perlu
   verifikasi bisnis, tetapi bukan API resmi dan butuh proses persisten.
2. **Fonnte / penyedia lokal** — API HTTP sederhana, berbayar per pesan.
3. **WhatsApp Business API (WABA)** — resmi, stabil, tetapi butuh verifikasi bisnis,
   template disetujui, dan biaya per percakapan.

Kebutuhan utama: **jangan sampai kode fitur terikat pada satu vendor.** Nomor
WhatsApp belum tersedia saat pengembangan dimulai.

## Keputusan

1. Semua pengiriman lewat interface `NotificationProvider`
   (`src/lib/providers/types.ts`). Fitur tidak pernah memanggil vendor langsung.
2. Pesan **tidak dikirim inline**. Fitur menulis baris ke `notification_outbox`.
3. **Worker terpisah** mengonsumsi outbox dan memanggil provider. Worker berjalan di
   Railway/VPS, bukan di Vercel, karena butuh Chromium dan session persisten.
4. `MockNotificationProvider` adalah default saat development, sehingga seluruh alur
   bisa dibangun dan dites tanpa nomor WhatsApp.
5. Setiap percobaan kirim dicatat di `notification_logs` (append-only).

Alur:

```
fitur → notification_outbox (pending)
              ↓ (worker polling / SKIP LOCKED)
        provider.sendText()
              ↓
        notification_logs + update status outbox
```

## Konsekuensi

**Positif**

- Ganti vendor = tambah satu adapter + ubah satu env (`WA_PROVIDER`).
- Pesan tahan restart: tidak hilang saat worker mati atau deploy.
- Retry, backoff, dead-letter, dan audit tersedia sejak awal.
- Pengembangan dan test tidak menunggu kredensial.

**Negatif**

- Ada satu service tambahan yang harus di-deploy dan dipantau.
- Pengiriman tidak instan (tergantung interval polling; target < 10 detik).
- Perlu mekanisme `SKIP LOCKED` agar dua worker tidak mengirim pesan yang sama.

**Risiko operasional open-wa**

- Wajib nomor khusus, bukan nomor utama klinik.
- Risiko ban nyata karena bukan API resmi → pacing manusiawi, tanpa broadcast massal.
- RAM 300–600 MB per instance.

## Aturan implementasi

- `idempotency_key` unik di outbox; menulis dua kali dengan kunci sama = satu pesan.
- Status outbox: `pending → processing → sent | failed → dead`.
- Kegagalan permanen (nomor tidak valid) langsung `dead`, bukan retry selamanya.
