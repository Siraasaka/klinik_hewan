-- 0074 — Nomor rekam medis per kunjungan (RM-YYYYMMDD-####).
--
-- Nomor terbit saat rekam medis pertama sebuah kunjungan disimpan. Revisi
-- memakai nomor yang sama karena terikat ke visit_id, bukan ke baris SOAP.
-- Urutan memakai sequence global seperti invoice, bukan reset harian.

create sequence if not exists public.medical_record_number_seq;

alter table public.visits
  add column if not exists medical_record_number text;

-- Backfill kunjungan yang sudah punya rekam medis, memakai tanggal rekam
-- medis pertama (WIB).
with first_record as (
  select visit_id, min(created_at) as first_at
    from public.medical_records
   group by visit_id
)
update public.visits v
   set medical_record_number =
       'RM-' || to_char(fr.first_at at time zone 'Asia/Jakarta', 'YYYYMMDD') || '-' ||
       lpad(nextval('public.medical_record_number_seq')::text, 4, '0')
  from first_record fr
 where fr.visit_id = v.id
   and v.medical_record_number is null;

create unique index visits_medical_record_number_key
  on public.visits (medical_record_number);

create or replace function app.assign_visit_medical_record_number()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.visits
     set medical_record_number =
         'RM-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD') || '-' ||
         lpad(nextval('public.medical_record_number_seq')::text, 4, '0')
   where id = new.visit_id
     and medical_record_number is null;
  return new;
end;
$$;

drop trigger if exists medical_records_assign_visit_number on public.medical_records;
create trigger medical_records_assign_visit_number
  before insert on public.medical_records
  for each row execute function app.assign_visit_medical_record_number();

grant usage, select on sequence public.medical_record_number_seq
  to authenticated, service_role;
