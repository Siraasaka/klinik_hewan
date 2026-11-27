-- 0038 — Kandang: ukuran dan tarif harian untuk dashboard rawat inap.
-- "Kandang rusak" memakai kolom `active = false` yang sudah ada.

alter table public.kennels
  add column if not exists size_label text,
  add column if not exists daily_rate bigint not null default 0;

alter table public.kennels
  drop constraint if exists kennels_daily_rate_check;
alter table public.kennels
  add constraint kennels_daily_rate_check check (daily_rate >= 0);

alter table public.kennels
  drop constraint if exists kennels_size_label_check;
alter table public.kennels
  add constraint kennels_size_label_check
  check (size_label is null or length(trim(size_label)) between 1 and 40);

comment on column public.kennels.size_label is 'Ukuran kandang, mis. 2 x 2 m.';
comment on column public.kennels.daily_rate is 'Tarif harian bawaan (rupiah) saat hewan dimasukkan.';
