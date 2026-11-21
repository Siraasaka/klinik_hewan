# PROGRESS

Memori antar sesi. Update di akhir setiap fase, sebelum sesi ditutup.

**Legenda:** `[ ]` belum · `[~]` sedang jalan · `[x]` selesai & terverifikasi
`[!]` butuh kredensial / tindakan pengguna

---

## M0 — Fondasi & Kontrak

- [x] **0.1** ADR 0001–0008 di `docs/adr/`
- [x] **0.2** Scaffold: Next.js 16.4.6, TS, Tailwind v4, App Router, `src/`
- [x] **0.3** Migrasi skema inti (9 berkas) + `seed.sql` — lolos parser PostgreSQL
- [x] **0.4** RLS + helper peran + policy per tabel + audit log (SQL)
- [x] **0.5** Design system (Poppins/Inter, token), shadcn/ui, app shell admin + portal
- [x] **0.6** Kontrak provider, mock/open-wa/manual/QRIS, outbox + retry, 62 test
- [x] **0.7** Catatan referensi OpenVPM → `docs/reference/openvpm-notes.md`
- [!] **0.4b** Verifikasi login 5 peran ke Supabase sungguhan
- [!] **0.3b** Jalankan `supabase db reset` (butuh Docker + project Supabase)
- [ ] **Gate M0** login 5 peran + 1 pesan mock masuk `notification_logs`

### Yang sudah berjalan sekarang

- `npm run check` hijau: typecheck, lint, 62 test, validasi SQL.
- `npm run build` sukses; `/`, `/masuk`, `/admin`, `/portal` merender 200.
- Mode demo: tanpa env Supabase, shell tetap bisa direview.

### Catatan teknis

- Next.js **16.4.6** → `middleware` diganti **`proxy.ts`**; `cacheComponents` aktif.
  Route yang butuh sesi memakai `export const instant = false`.
- Tailwind v4: token di `src/app/globals.css` (`@theme inline`).
- `shadcn init` menimpa token brand; sudah dipulihkan. Jangan jalankan init ulang
  tanpa membackup `globals.css`.
- `@types/node` dipin `^22` (vitest 5 menolak `^20`).
- `vitest.config.mts` + `import.meta.dirname`.
- Tidak ada Docker/Postgres lokal → migrasi divalidasi parser, bukan dijalankan.
- `/admin/<section>` yang tidak dikenal mengembalikan UI 404 dengan status 200
  (keterbatasan streaming). Tidak berdampak untuk halaman internal.
- Seed membuat `auth.users` lewat SQL; jika versi Supabase berbeda, buat user
  lewat Dashboard lalu isi `staff` manual.

## M1 — Slice Kunjungan Utuh

- [ ] CRUD pemilik & hewan, kartu alergi
- [ ] Booking + slot dokter + link publik
- [ ] Check-in, nomor antrean, triase, jalur darurat
- [ ] SOAP + vital + peringatan alergi
- [ ] Resep: saran dosis → approve dokter → potong stok FIFO
- [ ] Kasir: invoice, pembayaran, struk 58/80/A5
- [ ] E2E Playwright satu pasien booking → struk

## M2 — Operasional Lengkap

- [ ] Inventori (batch, expired, min stock)
- [ ] Vaksinasi + kartu vaksin PDF
- [ ] Rawat inap & penitipan + catatan harian
- [ ] Grooming
- [ ] Worker open-wa live + `${notification_outbox}` consumer
- [ ] Otomasi H-1/H+1/H+3/booster/stok/piutang

## M3 — Portal Klien & Pembayaran

- [ ] Login OTP WhatsApp
- [ ] Beranda hewan, booking publik, riwayat, kartu vaksin
- [ ] Tagihan, QRIS, DP/cicilan, rekonsiliasi

## M4 — Insight, Hardening, Go-Live

- [ ] Laporan + panel owner
- [ ] Hardening: audit RLS, rate limit, backup, monitoring
- [ ] UAT, training, SOP, go-live

## M5 — Opsional: AI

- [ ] Ringkasan SOAP (draft, wajib approve)
- [ ] Draft balasan chat (tidak auto-send)
- [ ] Prediksi stok
