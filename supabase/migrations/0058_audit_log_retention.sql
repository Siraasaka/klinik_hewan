-- 0058: Retensi audit log bulanan.
--
-- * Audit log tetap append-only untuk aplikasi (UPDATE/DELETE ditolak), kecuali
--   lewat public.purge_audit_logs() yang menyalakan flag transaksi
--   `app.audit_purge` dan hanya boleh menghapus baris SEBELUM awal bulan WIB
--   berjalan.
-- * pg_cron memanggilnya tiap hari 00.05 WIB; praktis menghapus log bulan lalu
--   pada tanggal 1. Admin diingatkan di beranda 5 hari sebelumnya untuk
--   mengunduh CSV.
-- * Penghapusan dicatat sebagai baris `audit.purge` (pelaku: sistem).

create or replace function app.audit_month_start()
returns timestamptz
language sql
stable
set search_path = pg_catalog, pg_temp
as $$
  select date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
$$;

create or replace function app.audit_logs_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE'
     and current_setting('app.audit_purge', true) = 'on'
     and old.created_at < app.audit_month_start() then
    return old;
  end if;
  raise exception
    'Tabel %.% bersifat append-only; buat baris baru, jangan ubah/hapus baris lama',
    tg_table_schema, tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

drop trigger if exists audit_logs_append_only on public.audit_logs;
create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function app.audit_logs_guard();

create or replace function public.purge_audit_logs()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cutoff  timestamptz := app.audit_month_start();
  v_deleted integer;
begin
  perform set_config('app.audit_purge', 'on', true);
  delete from public.audit_logs where created_at < v_cutoff;
  get diagnostics v_deleted = row_count;
  perform set_config('app.audit_purge', 'off', true);

  if v_deleted > 0 then
    insert into public.audit_logs (actor_id, actor_role, action, entity_type, after)
    values (null, null, 'audit.purge', 'audit_logs',
            jsonb_build_object('deleted', v_deleted, 'before', v_cutoff));
  end if;
  return v_deleted;
end;
$$;

revoke all on function public.purge_audit_logs() from public, anon, authenticated;
grant execute on function public.purge_audit_logs() to service_role;

create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'purge-audit-logs';
-- 17.05 UTC = 00.05 WIB.
select cron.schedule('purge-audit-logs', '5 17 * * *', $$select public.purge_audit_logs()$$);
