# Audit Performa Database — 29 Nov 2026

Audit `pg_stat_statements` + struktur Supabase `qbohhnodbckqmftepkqw` (Postgres
17.12, `ap-southeast-1`). Semua angka diukur langsung, bukan perkiraan.

## Ringkasan

| Metrik (sejak reset 21 Nov) | Nilai |
|---|---|
| Total panggilan | 139.188 |
| Total waktu eksekusi | 164 s (termasuk ~10 s uji sintetis sesi audit) |
| Rata-rata per panggilan | 1,18 ms |
| Cache hit | 99,99 % |
| Query aplikasi terlama (rata-rata) | `v_invoice_summary` 17,85 ms |

**Judul "28 query lambat" menyesatkan.** ~30 % waktu database habis di
introspeksi tooling, bukan aplikasi:

| Query | Pemanggil | Calls | Total | Rata-rata |
|---|---|---|---|---|
| `pg_available_extensions` | Supabase Studio | 41 | 15.407 ms (9,4 %) | 375,8 ms |
| hitung total waktu `pg_stat_statements` | Studio | 21 | 13.680 ms (8,3 %) | 651,5 ms |
| `pg_timezone_names` | PostgREST (inisialisasi koneksi) | 48 | 10.598 ms (6,5 %) | 220,8 ms |
| tipe dasar domain (schema cache) | PostgREST | 48 + 48 | 6.116 ms (3,7 %) | 56–71 ms |
| `pg_walfile_name_offset` | health check | 8 | 2.015 ms (1,2 %) | 251,9 ms |

Sisanya: tulis Auth (`sessions` + `refresh_tokens` ±2,6 %) dan query aplikasi.
Tidak ada query aplikasi yang rata-ratanya di atas 25 ms pada data sekarang.

## Temuan berperingkat

### P0 — Helper RLS dievaluasi per baris (sudah diperbaiki)

`app.has_role()` / `app.is_staff()` / `app.current_owner_id()` ditulis langsung
di `using`/`with check`. Karena berupa SQL STABLE yang memanggil fungsi lain,
planner tidak mengangkatnya jadi InitPlan: satu lookup `staff`/`owner_users`
**per baris** yang dipindai. `staff_pkey` sendiri menerima 261.255 scan.

Bukti pada data sintetis (transaksi `ROLLBACK`, role `authenticated`):

| Query | Sebelum | Sesudah |
|---|---|---|
| `v_drug_stock` — 1.000 batch / 20.000 pergerakan | 1.969 ms, 46.186 buffer | 18 ms, 390 buffer |
| `v_invoice_summary` limit 100 — 20.000 invoice | 2.005 ms, 40.428 buffer | 2,8 ms, 133 buffer |

Perbaikan: `(select app.has_role(...))` di 28 policy (`0046_rls_initplan_wrap.sql`).
Semantik izin tidak berubah.

### P0 — Tiga daftar tanpa indeks urutan (sudah diperbaiki)

| Query | Filter + urutan | Indeks |
|---|---|---|
| `v_invoice_summary` | `order by created_at desc limit n` | `invoices (created_at desc)` |
| `booking_requests` | `order by created_at desc limit n` | `booking_requests (created_at desc)` |
| `payments` (laporan) | `status = 'confirmed' and paid_at between … order by paid_at desc` | `payments (status, paid_at desc)` |

`payments_status_idx` yang hanya `(status)` dibuang karena komposit baru
melayani filter status saja (leftmost prefix).

### P1 — `v_batch_remaining`: agregasi seluruh ledger tiap dibaca

View menjumlahkan **semua** `stock_movements` untuk **semua** batch, lalu
dipakai bertingkat oleh `v_drug_stock` dan `v_expiring_batches`. Biaya linear
terhadap umur ledger: 20 ms pada 20 ribu pergerakan (setelah 0046), ~100 ms pada
100 ribu. Belum jadi masalah hari ini (data live 6 baris).

Tindakan: **tidak diubah**. Solusi cepat (tabel saldo / trigger) menduplikasi
kebenaran ledger dan berisiko drift. Ambang: bila `stock_movements` > ~100 ribu
baris, ganti dengan snapshot per batch yang di-refresh worker, atau kolom saldo
yang dijaga trigger dengan test rekonsiliasi.

### P1 — `v_patient_directory`: 3 subquery berkorelasi + sort penuh

Tiga subquery (`allergy_count`, `condition_count`, `has_severe_allergy`) per
hewan, plus `order by owner_name, pet_name` yang tidak bisa dilayani indeks
lintas tabel. Terukur 5.000 hewan: daftar 11,5 ms, pencarian `ilike` 16,2 ms.
Trigram `owners_full_name_trgm` / `pets_name_trgm` tidak pernah terpakai karena
pencarian lewat view dengan `ilike` atas kolom hasil join.

Tindakan: **tidak diubah**. Bila melewati ~30 ribu hewan: pindahkan `ilike` ke
tabel dasar, atau ganti tiga subquery jadi satu `left join lateral` agregat.

### P2 — Indeks tidak terpakai & write cost

46 indeks `idx_scan = 0`, termasuk 35 dari `0042_fk_indexes.sql` yang baru
sehari. Biaya tulisnya kecil sekarang, tetapi tinjau setelah 30 hari trafik:
buang yang tetap nol (`unused_index` di Advisor), kecuali penutup FK yang
menjaga integritas operasi hapus.

### P2 — Insert `stock_movements` memicu agregasi per baris

Trigger `app.check_stock_available()` menjumlah ledger batch pada setiap insert
(±0,5 ms/baris). Normal untuk transaksi obat satu-satu; hanya berarti untuk
impor massal. Jangan mengimpor pergerakan stok tanpa menonaktifkan trigger atau
memecah batch.

### P2 — Koneksi dingin / pooler

`pg_timezone_names` 48 kali × 220 ms dengan **0 % cache hit**: tanda koneksi
baru, bukan query lambat. Perbaikannya konfigurasi, bukan SQL: deploy di region
yang sama (`ap-southeast-1`, sudah direncanakan), pakai pooler mode transaction,
jangan membuat koneksi per request.

## Struktur database

41 tabel, 12 view, 130 policy RLS. Tidak ada tabel redundan; pemisahan
`vaccinations`/`vaccine_programs`, `notification_outbox`/`notification_logs`,
`booking_requests`/`visits`, dan `service_prices` (riwayat harga) memang
fungsional. Catatan yang bukan masalah:

- `boarding_stays` melayani rawat inap dan penitipan — satu siklus hidup, disengaja.
- `webhook_events` masih kosong (menunggu M3).
- `booking_rate_limit_buckets` tanpa policy: hanya lewat RPC `security definer`.
- `notification_outbox` tanpa policy UPDATE: hanya worker `service_role`.

Fungsi: semua `app.*` `security definer` dengan `search_path` tetap; RPC publik
adalah pembungkus `security invoker`. Tidak ada perubahan diperlukan.

## Yang diterapkan

| Migrasi | Isi |
|---|---|
| `0046_rls_initplan_wrap.sql` | 28 policy: helper RLS dibungkus `(select …)` |
| `0047_perf_indexes.sql` | 3 indeks + buang `payments_status_idx` |

Verifikasi:

| Cek | Hasil |
|---|---|
| Policy memakai `(select app.…)` | 122 / 130 (8 sisanya tidak memanggil helper) |
| Policy masih memanggil helper per baris | 0 |
| Uji RLS `authenticated` | staf: 3 owner / 3 hewan / 1 kunjungan / 6 pergerakan / 73 audit; klien: 1 owner / 2 hewan / 1 kunjungan / 0 pergerakan / 0 audit — sama seperti sebelum migrasi |
| `npm run check` | hijau |
| Validasi SQL | 47 / 47 |

## Cara memantau

```sql
-- indeks yang masih nol setelah 30 hari
select relname, indexrelname, idx_scan
from pg_stat_user_indexes
where schemaname = 'public' and idx_scan = 0 and indexrelname not like '%_pkey'
order by relname;

-- query aplikasi teratas, abaikan introspeksi
select left(regexp_replace(query, '\s+', ' ', 'g'), 80) q, calls,
       round(mean_exec_time::numeric, 2) mean_ms
from pg_stat_statements
where query not ilike '%pg_available%' and query not ilike '%pg_timezone_names%'
  and query not ilike '%pg_catalog%'
order by total_exec_time desc limit 15;
```
