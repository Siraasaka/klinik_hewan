# OpenVPM — catatan referensi

- Status: **referensi saja**. Tidak di-fork, tidak menjadi dependency, tidak ada kode yang disalin.
- Sumber: `github.com/evangauer/openvpm` (branch `main`, dicek 21 Nov 2026)
- Lisensi: **AGPL-3.0** · 68 bintang saat dicek

## Kenapa jadi referensi

OpenVPM adalah PIMS veteriner open-source yang paling dekat dengan kebutuhan kita:
alur klinik lengkap (appointment → encounter → catatan klinis → invoice), inventory
dengan lot/batch, dan portal klien. Layak dipelajari sebelum mendesain sendiri.

## Apa yang mereka pakai

| Lapisan | Pilihan mereka |
|---|---|
| Frontend | Next.js 15 App Router, TypeScript, React 19 |
| UI | shadcn/ui + Radix + Tailwind |
| API | tRPC (dashboard) + REST `/api/v1` |
| Database | PostgreSQL 16 + Drizzle ORM |
| Auth | NextAuth.js, RBAC, TOTP MFA opsional |
| Notifikasi | Resend (email) + Telnyx SMS (Twilio fallback) |
| Pembayaran | Stripe |
| Multi-tenant | Ya — relasi `practice` eksplisit + RLS |
| Testing | Vitest + Playwright |
| Deploy | Docker Compose atau Vercel |

## Yang kita ambil secara konsep

1. **Visit closeout terhubung.** Handoff klinis → rencana tindak lanjut → invoice /
   tanpa biaya → checkout, dalam satu alur. Kita terjemahkan ke state machine
   `treatment → awaiting_payment → paid → completed` (ADR 0005).
2. **Treatment template mengisi draft invoice.** Instruksi pengobatan menghasilkan
   baris invoice otomatis. Rencana kita: resep + layanan → draft invoice di M1.
3. **Batch & kedaluwarsa.** Mereka menyimpan lot/batch dan tanggal kedaluwarsa,
   plus auto-deduction saat obat keluar. Kita mengambil idenya tetapi lebih ketat:
   stok **hanya** berubah lewat ledger `stock_movements` (ADR 0008).
4. **Portal klien terpisah** dari dashboard staf, dengan rute sendiri.
5. **RBAC berlapis** (peran + RLS). Kita pakai 5 peran sesuai blueprint, bukan 5
   peran mereka persis (mereka punya Viewer read-only).
6. **Clinic pilot readiness** sebagai kerangka UAT dan go-live di M4.

## Yang kita tolak

| Hal | Alasan |
|---|---|
| Kode / fork | AGPL-3.0: karya turunan wajib AGPL. Kita tidak ingin terikat. |
| Multi-tenant `practice_id` | Kita single tenant (ADR 0002). |
| tRPC + Drizzle + NextAuth | Stack kita Supabase (Postgres + RLS + Auth). Menambah lapisan hanya menambah biaya. |
| Stripe / Telnyx / Resend | Pasar Indonesia: QRIS/transfer + WhatsApp. Lihat ADR 0003 & 0004. |
| Bahasa Inggris & asumsi pasar AS | UI kita bahasa Indonesia; istilah medis tetap standar. |

## Perbedaan yang disengaja

1. **Satu tabel `visits`** untuk janji + kunjungan. Mereka memisahkan appointment dan
   encounter; kita menggabungkannya karena relasinya praktis 1:1.
2. **Dosis adalah saran** dengan kolom `approved_dose` terpisah. Di OpenVPM, dosis
   bagian dari catatan klinis; kita membuat persetujuan dokter sebagai gerbang wajib
   sebelum resep bisa final (ditegakkan trigger database).
3. **Uang integer rupiah**, bukan desimal.
4. **Outbox + worker terpisah** untuk WhatsApp, karena open-wa butuh proses persisten.

## Catatan lisensi

Ide arsitektur dan alur kerja tidak terkena hak cipta. Yang tidak boleh: menyalin
berkas, menyalin skema secara verbatim, atau membuat karya turunan dari kode mereka
tanpa mematuhi AGPL-3.0. Dokumen ini hanya catatan observasi.
