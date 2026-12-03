# Migrasi Live ↔ Repo

Sumber kebenaran skema adalah **database live**. File di `supabase/migrations/`
adalah urutan replay untuk database baru. Dokumen ini mencatat semua tempat
keduanya tidak 1:1, supaya sesi berikutnya tidak menebak atau bentrok nomor.

Terakhir direkonsiliasi: **4 Des 2026** (Sesi 6). `list_migrations` mencatat 65
entri live (terakhir `billing_non_clinical_profile_login_audit`); repo punya 68
file migrasi (setelah rename di bawah).

## Aturan

1. Jangan menambah migrasi dengan nomor yang sudah ada di daftar ini atau di
   `supabase/migrations/`.
2. Migrasi yang sudah diterapkan live tidak diubah isinya; kalau perlu koreksi,
   tulis migrasi baru.
3. Rename file yang sudah terlanjur dipakai live hanya boleh sambil mencatatnya
   di sini (lihat tabel).
4. Jalur apply proyek ini = MCP `apply_migration` / Management API. Beberapa
   migrasi diterapkan lewat jalur yang **tidak mencatat versi** — objeknya ada
   di live tetapi tidak muncul di `list_migrations` (lihat tabel "Tidak tercatat").

## Nomor / nama yang berbeda

| Live (version) | Nama di live | File repo | Catatan |
|---|---|---|---|
| `20261201075145` | `0061_medical_record_amend_archive` | `0062_medical_record_amend_archive.sql` | Live sudah punya kolom `change_note/archived_*` + RPC `archive_medical_record`/`restore_medical_record`. Renumber karena `0061` dipakai `pet_weight_history`. Migrasi idempotent. |
| `20261202053605` | `0058_invoice_updated_at` | `0063_invoice_updated_at.sql` | Renumber karena `0058` sudah dipakai `audit_log_retention`. |
| `20261202062252` | `pet_weight_history` | `0061_pet_weight_history.sql` | Nama live tanpa prefix nomor. |
| `20261128195605` dan `20261128195618` | `rls_initplan_wrap` (2 entri) | `0046_rls_initplan_wrap.sql` | Diterapkan dua kali; isinya idempotent. Tidak perlu diulang. |
| — | `0050` tidak ada | — | Nomor dilewati sejak awal; tidak ada objek yang hilang. |

## Objek live yang tidak tercatat di `list_migrations`

| File repo | Bukti di live |
|---|---|
| `0058_audit_log_retention.sql` | fungsi `public.purge_audit_logs()` ada; cron `purge-audit-logs` aktif |
| `0059_vitals_weight_sync.sql` | trigger `vitals_sync_pet_weight` pada `public.vitals` |
| `0060_portal_booking_requests.sql` | RPC `public.my_booking_requests()` ada |

Ketiganya sudah diverifikasi lewat SQL live pada 3 Des 2026. Jangan apply ulang
kecuali memang ingin memperbarui definisinya (aman: `create or replace`).

## Nama live tanpa prefix nomor (tetap 1:1 dengan file repo)

`patient_directory`=0011 · `booking_requests`=0012 · `visit_queue`=0013 ·
`client_signup`=0014 · `client_signup_audit`=0015 ·
`inventori_stok_adjustment`=0020 · `fix_invoice_batch_order`=0021 ·
`slot_booking_pending`=0022 · `rawat_inap_live_hardening`=0024 ·
`rawat_inap_hardening`=0026 · `automation_wib_dates`=0030 ·
`rawat_inap_kandang`=0038 · `medical_record_read`=0039 ·
`rls_initplan_wrap`=0046 · `perf_indexes`=0047 · `client_email_walkin`=0056 ·
`pet_weight_history`=0061 · `admin_medical_writer`=0064 ·
`mark_superseded_security_definer`=0065 · `booking_client_link`=0068 ·
`billing_non_clinical_profile_login_audit`=0069.

## Catatan lain

- `0023_rawat_inap.sql` adalah **no-op** (isinya dikomentari); skema rawat inap
  live berasal dari `0006_ops.sql` + `0024_rawat_inap_live_hardening.sql`.
- `0024`/`0026` di live tercatat dengan nama tanpa prefix, tetapi isinya sesuai
  file repo.
- Jangan pakai `supabase db push` untuk proyek ini selama versi live masih
  timestamp sementara file repo memakai nomor urut — lihat aturan 4.

## Cara memeriksa ulang

1. `list_migrations` (MCP Supabase) → bandingkan dengan `supabase/migrations/`.
2. Untuk objek yang tidak tercatat: cek langsung
   (`pg_proc`, `pg_trigger`, `cron.job`, `information_schema.columns`).
3. Tambahkan baris baru ke tabel di atas bila ada perbedaan baru.
