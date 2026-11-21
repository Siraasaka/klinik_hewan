# ADR 0005 — Satu tabel `visits` dengan state machine eksplisit

- Status: **Diterima**
- Tanggal: 2026-11-20

## Konteks

Alur pasien: booking → konfirmasi → check-in → triase → pemeriksaan → tindakan →
pembayaran → selesai. Banyak sistem memisahkan `appointments` (janji) dan `visits`
(kunjungan), lalu harus menyinkronkan keduanya.

Pemisahan itu masuk akal bila janji dan kunjungan punya siklus hidup yang benar-benar
berbeda (mis. satu janji bisa menghasilkan beberapa kunjungan). Di klinik ini,
praktis selalu 1:1.

## Keputusan

1. **Satu tabel `visits`** yang dimulai pada status `booked` dan berakhir pada
   `completed`, `cancelled`, atau `no_show`.
2. Status dan transisinya didefinisikan di `src/lib/domain/visit-status.ts` dan
   divalidasi di server. UI hanya menampilkan tombol untuk transisi legal.
3. Database menyimpan status sebagai `text` + `CHECK`, bukan enum Postgres, agar
   penambahan status tidak butuh migrasi tipe yang mahal.
4. Pasien darurat boleh melompat `checked_in → in_exam` hanya bila `priority = true`.
   Alur normal wajib melewati `triaged`.

## State machine

```
booked → confirmed → checked_in → triaged → in_exam → treatment
      → awaiting_payment → paid → completed

booked/confirmed → cancelled | no_show | rescheduled
in_exam → treatment ⇄ in_exam
no_show → rescheduled
```

## Konsekuensi

**Positif**

- Satu sumber kebenaran; tidak ada bug sinkronisasi janji ↔ kunjungan.
- Riwayat lengkap satu pasien ada di satu baris + catatan medis terkait.
- State machine bisa diuji sebagai fungsi murni (25 test sudah ada).

**Negatif**

- Booking berulang (kontrol mingguan) harus membuat baris `visits` baru, bukan
  memperpanjang baris lama. Ini disengaja: tiap kunjungan punya rekam medis sendiri.
- Field yang hanya relevan untuk janji (mis. `scheduled_at`) tetap ada di tabel yang
  sama meski sudah lewat check-in.

## Aturan implementasi

- Transisi ilegal harus gagal di server, bukan hanya disembunyikan di UI.
- Setiap transisi menulis `audit_logs` (status lama → status baru, oleh siapa).
- Nomor antrean unik per tanggal: `unique (queue_date, queue_number)`.
