# PROGRESS

Memori antar sesi. Update di akhir setiap fase, sebelum sesi ditutup.

**Legenda:** `[ ]` belum · `[~]` sedang jalan · `[x]` selesai & terverifikasi
`[!]` butuh kredensial / tindakan pengguna

---

## M0 — Fondasi & Kontrak

- [x] **0.1** ADR 0001–0008 di `docs/adr/`
- [x] **0.2** Scaffold: Next.js 16.4.6, TS, Tailwind v4, App Router, `src/`
- [x] **0.3** Migrasi skema inti + `seed.sql` — diterapkan ke Supabase live
- [x] **0.4** RLS + helper peran + policy per tabel + audit log
- [x] **0.5** Design system (Poppins/Inter, token), shadcn/ui, app shell admin + portal
- [x] **0.6** Kontrak provider, mock/open-wa/manual/QRIS, outbox + retry, test
- [x] **0.7** Catatan referensi OpenVPM → `docs/reference/openvpm-notes.md`
- [x] **Gate M0** login 5 peran + pesan mock tercatat di `notification_logs`

### Database live

- Project ref: `qbohhnodbckqmftepkqw` (`https://qbohhnodbckqmftepkqw.supabase.co`)
- 10 migrasi terpasang (0001 … 0010), `list_migrations` cocok dengan folder.
- Seed: `staff=5`, `services=9`, `drugs=5`, `owners=2`, `pets=3`, `auth.users=6`.
- `NEXT_PUBLIC_SUPABASE_URL` + anon key ada di `.env.local` (gitignored).

Hasil verifikasi (21 Nov 2026):

| Cek | Hasil |
|---|---|
| Login 6 akun seed | semua berhasil (`Klinik123!`) |
| RLS staf | owner/admin lihat 5 staf; dokter/resepsi/paramedis hanya dirinya |
| RLS klien | 0 baris `staff`, 1 baris `owners` (miliknya), 1 tautan `owner_users` |
| `GET /admin` tanpa cookie | 307 → `/masuk?next=/admin` |
| `GET /admin` dengan cookie owner | 200, nama "drh. Ayu Prameswari", tanpa badge demo |
| Menu per peran | resepsionis: ada Kasir, tanpa Pengaturan & Rekam medis |
| Outbox → log | baris outbox dibuat (owner/resepsi), 1 `notification_logs` status `sent` |

### Catatan teknis

- Next.js **16.4.6** → `middleware` diganti **`proxy.ts`**; `cacheComponents` aktif.
  Route yang butuh sesi memakai `export const instant = false`.
- Tailwind v4: token di `src/app/globals.css` (`@theme inline`).
- `shadcn init` menimpa token brand; sudah dipulihkan. Jangan jalankan init ulang
  tanpa membackup `globals.css`.
- **Project Supabase baru tidak memberi GRANT otomatis** ke `anon`/`authenticated`/
  `service_role`. Tanpa `0010_grants.sql`, login sukses tapi setiap query ditolak
  `permission denied for table ...`. RLS tetap jadi gerbang utama.
- Seed lama gagal login dengan `Database error querying schema` karena kolom
  `confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change`
  bernilai NULL. GoTrue memindainya sebagai string — seed sekarang mengisi `''`.
- `apply_migration` MCP memakai timestamp per detik. Dua panggilan dalam detik yang
  sama → `duplicate key ... schema_migrations_pkey`. Beri jeda ~1,3 detik.
- Mengirim SQL panjang ke MCP: jalankan static file server lokal
  (`node -e` di port 3999 menyajikan folder `supabase/`), lalu `fetch` di dalam
  Code Mode dan teruskan ke `apply_migration` — SQL tidak perlu ditempel ke chat.
- `notification_outbox` sengaja **tanpa policy UPDATE**: hanya worker (`service_role`)
  yang boleh mengubah status. Staf hanya insert + read.
- Tidak ada Docker/psql lokal → migrasi divalidasi parser (`npm run validate:sql`),
  lalu diterapkan ke Supabase lewat MCP.
- `/admin/<section>` tak dikenal mengembalikan UI 404 dengan status 200
  (keterbatasan streaming). Tidak berdampak untuk halaman internal.
- `@types/node` dipin `^22` (vitest 5 menolak `^20`); `vitest.config.mts`.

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
- [ ] Worker open-wa live + consumer `notification_outbox`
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
