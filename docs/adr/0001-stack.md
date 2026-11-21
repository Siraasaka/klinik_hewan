# ADR 0001 — Stack: Next.js + TypeScript + Supabase

- Status: **Diterima**
- Tanggal: 2026-11-20

## Konteks

Klinik hewan kecil–menengah butuh sistem terjadi yang bisa dipakai staf non-teknis
di desktop, dan klien di ponsel. Tim pengembang efektif = satu orang + AI agent.
Waktu rilis lebih penting daripada fleksibilitas infrastruktur.

Kebutuhan keras:

1. Database relasional (riwayat medis, stok, invoice saling terkait).
2. Autentikasi dan otorisasi per peran tanpa membangun dari nol.
3. Realtime untuk antrean dan status rawat inap.
4. Penyimpanan berkas (foto hewan, hasil lab, PDF struk).
5. Biaya operasional rendah saat klinik masih kecil.

## Keputusan

- **Next.js 16 (App Router)** + **TypeScript** untuk web app, API, dan server actions.
- **Supabase** untuk Postgres, Auth, Storage, Realtime, dan Row Level Security.
- **Tailwind CSS v4** + **shadcn/ui** untuk UI aplikasi.
- **Vitest** untuk unit test domain; **Playwright** menyusul di M1 untuk E2E.
- Hosting web: **Vercel**. Worker WhatsApp: service terpisah (lihat ADR 0003).

## Konsekuensi

**Positif**

- Satu bahasa (TypeScript) dari UI sampai query.
- RLS membuat pembatasan data medis berada di database, bukan hanya di UI.
- Tidak ada server yang perlu dirawat untuk app utama.
- Preview deployment per PR memudahkan review per milestone.

**Negatif / risiko**

- Ketergantungan pada Supabase; mitigasi: skema tetap Postgres standar dan bisa
  dipindah ke Postgres mandiri.
- Serverless tidak bisa menjalankan proses persisten → memaksa arsitektur worker
  terpisah untuk WhatsApp. Ini justru diinginkan.
- Next.js 16 membawa breaking change; agent wajib membaca
  `node_modules/next/dist/docs/` sebelum menulis kode.

## Alternatif yang ditolak

| Alternatif | Alasan ditolak |
|---|---|
| Laravel + MySQL | Dua bahasa, dua deployment, ekosistem UI lebih lambat untuk tim kecil |
| Firebase | Model dokumen buruk untuk relasi stok/invoice/ledger |
| Supabase self-hosted sejak awal | Biaya perawatan tidak sepadan pada tahap ini |
