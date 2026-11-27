-- 0024 — Sinkronisasi rawat inap dengan skema 0006 yang sudah live.
-- 0023 tidak dijalankan: nama/kolomnya berbeda dari kontrak produksi.
create unique index if not exists boarding_stays_active_kennel_unique
  on public.boarding_stays (kennel_id)
  where status = 'active' and kennel_id is not null;

revoke update, delete, truncate on public.boarding_logs from authenticated;
grant select, insert on public.boarding_logs to authenticated;

grant select, insert, update on public.boarding_stays to authenticated;
