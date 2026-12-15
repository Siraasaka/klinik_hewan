-- 0076 — Pesan untuk resepsionis di halaman kunjungan (alur Krelos).
-- Bukan rekam medis: catatan operasional (mis. "bayar besok"), boleh diubah staf.

alter table public.visits
  add column if not exists reception_note text
    check (reception_note is null or char_length(reception_note) <= 500);

comment on column public.visits.reception_note is
  'Pesan dari ruang periksa untuk resepsionis/kasir; bukan bagian rekam medis.';
