-- 0054 — Rapikan istilah:
--   * Pemilik hewan = "klien": owners → clients, owner_users → client_users,
--     owner_id → client_id, owner_name/phone → client_name/phone.
--   * Peran staf 'owner' dihapus; pemegang kendali cukup 'admin'.
-- Policy & view merujuk tabel/kolom lewat OID, jadi ikut otomatis. Isi fungsi
-- disimpan sebagai teks → ditulis ulang di bawah.

-- 1. Peran owner → admin
update public.staff set role = 'admin' where role = 'owner';
alter table public.staff drop constraint if exists staff_role_check;
alter table public.staff add constraint staff_role_check
  check (role in ('admin', 'receptionist', 'vet', 'paramedic'));
drop trigger if exists staff_guard_owner_role on public.staff;
drop function if exists app.guard_staff_owner_role();

-- 2. Tabel & kolom
alter table public.owners rename to clients;
alter table public.owner_users rename to client_users;
alter table public.client_users rename column owner_id to client_id;
alter table public.pets rename column owner_id to client_id;
alter table public.visits rename column owner_id to client_id;
alter table public.invoices rename column owner_id to client_id;
alter table public.booking_requests rename column owner_name to client_name;

comment on table public.clients is 'Klien = pemilik hewan. Boleh tanpa akun login (didaftarkan resepsionis).';
comment on table public.client_users is 'Tautan akun login (auth.users) ke klien untuk portal.';
comment on table public.staff is 'Pegawai: admin, dokter (vet), resepsionis, paramedis.';

-- 3. Kolom view
do $$
declare r record;
begin
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.views v on v.table_schema = c.table_schema and v.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name like 'owner\_%'
  loop
    execute format('alter view public.%I rename column %I to %I',
      r.table_name, r.column_name, replace(r.column_name, 'owner_', 'client_'));
  end loop;
end $$;

-- 4. Nama indeks, constraint, policy
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'i' and c.relname like '%owner%'
  loop
    execute format('alter index public.%I rename to %I', r.relname,
      replace(replace(r.relname, 'owners', 'clients'), 'owner', 'client'));
  end loop;

  for r in
    select conrelid::regclass as tbl, conname from pg_constraint
    where connamespace = 'public'::regnamespace and contype in ('f', 'c') and conname like '%owner%'
  loop
    execute format('alter table %s rename constraint %I to %I', r.tbl, r.conname,
      replace(replace(r.conname, 'owners', 'clients'), 'owner', 'client'));
  end loop;

  for r in
    select tablename, policyname from pg_policies
    where schemaname = 'public' and policyname like 'owner%'
  loop
    execute format('alter policy %I on public.%I rename to %I', r.policyname, r.tablename,
      replace(replace(r.policyname, 'owners', 'clients'), 'owner', 'client'));
  end loop;
end $$;

-- 5. Fungsi: ganti nama, lalu tulis ulang isinya.
alter function app.current_owner_id() rename to current_client_id;
alter function public.link_owner_portal(uuid, text) rename to link_client_portal;

create or replace function app._rewrite_owner_text(p text)
returns text language sql immutable as $$
  select regexp_replace(regexp_replace(
    replace(replace(replace(replace(
      regexp_replace(regexp_replace(p, '\mowner_users\M', 'client_users', 'g'), '\mowners\M', 'clients', 'g'),
      'owner_id', 'client_id'), 'owner_name', 'client_name'), 'owner_phone', 'client_phone'),
      'link_owner_portal', 'link_client_portal'),
    '''owner''(::text)?,\s*', '', 'g'),
    ',\s*''owner''(::text)?', '', 'g');
$$;

do $$
declare
  r record;
  v_def text;
  v_acl text[];
  v_grantee text;
begin
  for r in
    select p.oid, p.proname, n.nspname, p.proacl, pg_get_function_identity_arguments(p.oid) args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'app') and p.prosrc ~ 'owner' and p.proname <> '_rewrite_owner_text'
  loop
    v_def := app._rewrite_owner_text(pg_get_functiondef(r.oid));
    if r.proname in ('create_booking', 'link_client_portal') then
      -- Nama parameter berubah: CREATE OR REPLACE tidak bisa, jadi drop + buat + izin ulang.
      execute format('drop function %I.%I(%s)', r.nspname, r.proname, r.args);
      execute v_def;
      execute format('revoke all on function %I.%I from public', r.nspname, r.proname);
      for v_grantee in
        select (aclexplode(r.proacl)).grantee::regrole::text
      loop
        if v_grantee not in ('postgres', '-') then
          execute format('grant execute on function %I.%I to %I', r.nspname, r.proname, v_grantee);
        end if;
      end loop;
    else
      execute v_def;
    end if;
  end loop;
end $$;

-- 6. Policy: buang 'owner' dari daftar peran (has_role(array['owner','admin',…])).
do $$
declare
  r record;
  v_sql text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check from pg_policies
    where schemaname in ('public', 'storage')
      and (qual like '%''owner''%' or with_check like '%''owner''%')
  loop
    v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if r.qual is not null then v_sql := v_sql || ' using (' || app._rewrite_owner_text(r.qual) || ')'; end if;
    if r.with_check is not null then v_sql := v_sql || ' with check (' || app._rewrite_owner_text(r.with_check) || ')'; end if;
    execute v_sql;
  end loop;
end $$;

drop function app._rewrite_owner_text(text);

-- Variabel template WA ikut nama baru (enqueue di atas kini mengisi client_name).
update public.notification_templates
   set body = replace(body, '{{owner_name}}', '{{client_name}}')
 where body like '%{{owner_name}}%';

-- 7. Daftar akun (0053) tanpa peran owner
create or replace view public.v_akun as
select
  u.email,
  case
    when s.id is not null then
      case s.role
        when 'admin' then 'Admin'
        when 'vet' then 'Dokter'
        when 'receptionist' then 'Resepsionis'
        when 'paramedic' then 'Paramedis'
      end
    when cu.client_id is not null then 'Klien'
    else 'Klien (belum tertaut)'
  end as jenis,
  coalesce(s.full_name, c.full_name, u.raw_user_meta_data ->> 'full_name') as nama,
  coalesce(c.phone, s.phone, u.raw_user_meta_data ->> 'phone') as whatsapp,
  case when s.id is not null then s.active else true end as aktif,
  u.email_confirmed_at is not null as email_terverifikasi,
  u.last_sign_in_at as terakhir_masuk,
  u.created_at as dibuat,
  u.id as user_id
from auth.users u
left join public.staff s on s.id = u.id
left join public.client_users cu on cu.user_id = u.id
left join public.clients c on c.id = cu.client_id;

revoke all on public.v_akun from public, anon, authenticated;

-- 8. Pastikan tidak ada sisa
do $$
declare v_left int;
begin
  select count(*) into v_left from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'app') and p.prosrc ~ '''owner''|owner_id|\mowners\M|owner_users';
  if v_left > 0 then raise exception 'Masih ada % fungsi yang merujuk owner', v_left; end if;
  select count(*) into v_left from pg_policies
  where schemaname in ('public', 'storage') and (qual like '%''owner''%' or with_check like '%''owner''%');
  if v_left > 0 then raise exception 'Masih ada % policy dengan peran owner', v_left; end if;
end $$;
