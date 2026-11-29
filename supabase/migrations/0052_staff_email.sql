-- 0052 — Email pegawai di tabel staff (spec pengaturan §4.1), supaya daftar
-- Pegawai bisa menampilkan email di bawah RLS tanpa membaca auth.users.

alter table public.staff add column if not exists email text;

update public.staff s
   set email = u.email
  from auth.users u
 where u.id = s.id and s.email is null;

create unique index if not exists staff_email_key on public.staff (lower(email));

-- Peran owner hanya lewat database, tidak dari UI (spec §4.4).
create or replace function app.guard_staff_owner_role()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.role = 'owner'
     and (tg_op = 'INSERT' or old.role is distinct from 'owner')
     and auth.role() = 'authenticated' then
    raise exception 'Peran owner tidak bisa diberikan dari aplikasi' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

drop trigger if exists staff_guard_owner_role on public.staff;
create trigger staff_guard_owner_role
  before insert or update of role on public.staff
  for each row execute function app.guard_staff_owner_role();
