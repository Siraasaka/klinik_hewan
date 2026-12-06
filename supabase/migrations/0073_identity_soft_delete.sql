-- 0073 — Identitas klien/hewan yang bisa dipakai ulang setelah arsip.
--
-- * Nomor WhatsApp klien unik hanya di antara klien aktif.
-- * Nama hewan unik per klien aktif (boleh sama antar klien).
-- * Nomor telepon dinormalisasi ke 62… di database, bukan hanya di aplikasi.
-- * Signup mandiri tidak mengklaim baris arsip; staf memulihkan atau menautkan.
-- * Tautan portal lama boleh dipindahkan staf bila klien lamanya sudah diarsip.

-- 1. Normalisasi nomor telepon (sama dengan src/lib/domain/patient.ts).
create or replace function app.normalize_phone(p text)
returns text
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  select case
    when digits = '' then ''
    when left(digits, 1) = '0' then '62' || substr(digits, 2)
    when left(digits, 1) = '8' then '62' || digits
    else digits
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as digits) s;
$$;

-- 2. Cegah update yang membuat dua klien aktif bernomor sama sebelum indeks
--    lama dilepas. Baris arsip boleh berbagi nomor.
do $$
declare
  v_dupes int;
begin
  select count(*) into v_dupes
    from (
      select app.normalize_phone(phone)
        from public.clients
       where archived_at is null
       group by 1
      having count(*) > 1
    ) d;
  if v_dupes > 0 then
    raise exception 'Ada % nomor klien aktif yang bentrok setelah normalisasi. Rapikan dulu.', v_dupes;
  end if;
end $$;

drop index if exists public.clients_phone_key;

update public.clients
   set phone = app.normalize_phone(phone)
 where phone is distinct from app.normalize_phone(phone);

create unique index clients_phone_active_key
  on public.clients (phone)
  where archived_at is null;

create or replace function app.normalize_client_phone()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.phone := app.normalize_phone(new.phone);
  return new;
end;
$$;

drop trigger if exists clients_normalize_phone on public.clients;
create trigger clients_normalize_phone
  before insert or update of phone on public.clients
  for each row execute function app.normalize_client_phone();

-- 3. Nama hewan unik hanya di dalam satu klien aktif.
do $$
declare
  v_dupes int;
begin
  select count(*) into v_dupes
    from (
      select client_id, lower(btrim(name))
        from public.pets
       where archived_at is null
       group by 1, 2
      having count(*) > 1
    ) d;
  if v_dupes > 0 then
    raise exception 'Ada % nama hewan kembar dalam satu klien. Rapikan dulu.', v_dupes;
  end if;
end $$;

create unique index pets_client_name_active_key
  on public.pets (client_id, lower(btrim(name)))
  where archived_at is null;

-- 4. Signup: nomor yang sudah dipakai klien aktif tidak diklaim; nomor milik
--    klien arsip boleh dipakai baris baru.
create or replace function app.handle_new_client()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_meta  jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_phone text := app.normalize_phone(coalesce(v_meta->>'phone', ''));
  v_name  text := nullif(trim(v_meta->>'full_name'), '');
  v_client uuid;
begin
  if v_meta->>'account_type' is distinct from 'client' then
    return new;
  end if;

  if v_phone = '' or v_phone !~ '^628[0-9]{7,11}$' then
    return new;
  end if;

  insert into public.clients (full_name, phone, email)
  values (
    coalesce(v_name, split_part(coalesce(new.email, 'klien'), '@', 1)),
    v_phone,
    new.email
  )
  on conflict (phone) where archived_at is null do nothing
  returning id into v_client;

  if v_client is null then
    insert into public.audit_logs
      (actor_id, actor_role, action, entity_type, entity_id, after)
    values (
      new.id, 'client', 'client.signup', 'clients', null,
      jsonb_build_object(
        'phone', v_phone,
        'linked', false,
        'reason', 'client_exists_requires_staff_link'
      )
    );
    return new;
  end if;

  insert into public.client_users (user_id, client_id)
  values (new.id, v_client)
  on conflict (user_id) do nothing;

  insert into public.audit_logs
    (actor_id, actor_role, action, entity_type, entity_id, after)
  values (
    new.id, 'client', 'client.signup', 'clients', v_client::text,
    jsonb_build_object('phone', v_phone, 'linked', true)
  );

  return new;
end;
$$;

comment on function app.handle_new_client() is
  'Membuat klien untuk pendaftar baru; klien lama hanya ditautkan staf (link_client_portal).';

-- 5. Tautan portal: pindahkan tautan dari klien arsip ke klien aktif.
create or replace function public.link_client_portal(p_client_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $function$
declare
  v_actor   uuid := auth.uid();
  v_role    text;
  v_email   text := lower(trim(coalesce(p_email, '')));
  v_user_id uuid;
  v_archived timestamptz;
begin
  select s.role
    into v_role
    from public.staff s
   where s.id = v_actor
     and s.active;

  if v_role is null or v_role not in ('admin') then
    raise exception 'Hanya admin yang boleh menautkan akun portal'
      using errcode = '42501';
  end if;

  if p_client_id is null then
    raise exception 'Klien tidak valid' using errcode = '22023';
  end if;

  select o.archived_at
    into v_archived
    from public.clients o
   where o.id = p_client_id;

  if not found then
    raise exception 'Klien tidak ditemukan' using errcode = 'P0002';
  end if;

  if v_archived is not null then
    raise exception 'Klien sudah diarsipkan' using errcode = '22023';
  end if;

  if v_email = '' then
    raise exception 'Email wajib diisi' using errcode = '22023';
  end if;

  select u.id
    into v_user_id
    from auth.users u
   where lower(u.email) = v_email
   limit 1;

  if v_user_id is null then
    raise exception 'Belum ada akun portal dengan email itu. Klien harus mendaftar dulu.'
      using errcode = 'P0002';
  end if;

  if exists (select 1 from public.staff s where s.id = v_user_id) then
    raise exception 'Akun staf tidak bisa dipakai sebagai akun portal klien'
      using errcode = '22023';
  end if;

  if exists (select 1 from public.client_users ou where ou.client_id = p_client_id) then
    raise exception 'Klien ini sudah tertaut ke akun portal' using errcode = '23505';
  end if;

  if exists (select 1 from public.client_users ou where ou.user_id = v_user_id) then
    if exists (
      select 1
        from public.client_users ou
        join public.clients c on c.id = ou.client_id
       where ou.user_id = v_user_id
         and c.archived_at is null
    ) then
      raise exception 'Akun itu sudah tertaut ke klien aktif lain' using errcode = '23505';
    end if;
    delete from public.client_users where user_id = v_user_id;
  end if;

  insert into public.client_users (user_id, client_id)
  values (v_user_id, p_client_id);

  update public.clients
     set email = case
                   when email like 'noemail+%@placeholder.local' then v_email
                   else email
                 end
   where id = p_client_id;

  return v_user_id;
end;
$function$;

-- 6. Konfirmasi booking: cocokkan ke klien aktif dengan nomor ternormalisasi.
--    Klien arsip tidak dipakai lagi; booking lama yang menunjuk klien arsip
--    jatuh ke pencarian nomor atau klien baru.
create or replace function public.confirm_booking(p_booking_id uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
declare
  v_actor  uuid := auth.uid();
  v_role   text;
  v_b      public.booking_requests;
  v_client uuid;
  v_pet    uuid;
  v_visit  uuid;
begin
  select s.role into v_role from public.staff s where s.id = v_actor and s.active;
  if v_role is null or v_role not in ('admin', 'receptionist') then
    raise exception 'Hanya admin/resepsionis aktif yang boleh mengonfirmasi booking'
      using errcode = 'insufficient_privilege';
  end if;

  select * into v_b from public.booking_requests where id = p_booking_id for update;
  if not found then
    raise exception 'Permintaan booking tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if v_b.status <> 'pending' then
    raise exception 'Permintaan sudah diputuskan' using errcode = 'check_violation';
  end if;

  v_client := v_b.client_id;
  if v_client is not null and exists (
    select 1 from public.clients c
     where c.id = v_client and c.archived_at is not null
  ) then
    v_client := null;
  end if;

  if v_client is null then
    select id into v_client
      from public.clients
     where archived_at is null
       and app.normalize_phone(phone) = app.normalize_phone(v_b.phone)
     order by created_at, id
     limit 1;
  end if;

  if v_client is null then
    insert into public.clients (full_name, phone, email)
    values (v_b.client_name, app.normalize_phone(v_b.phone), v_b.email)
    returning id into v_client;
  end if;

  select id into v_pet
    from public.pets
   where client_id = v_client
     and archived_at is null
     and lower(btrim(name)) = lower(btrim(v_b.pet_name))
   order by created_at, id
   limit 1;

  if v_pet is null then
    insert into public.pets (client_id, name, species, sex)
    values (v_client, v_b.pet_name, v_b.species, 'tidak_diketahui')
    returning id into v_pet;
  end if;

  insert into public.visits(
    pet_id, client_id, doctor_id, service_id, status, source,
    scheduled_at, scheduled_end_at, priority, chief_complaint, created_by
  ) values (
    v_pet, v_client, v_b.doctor_id, v_b.service_id, 'confirmed', 'public',
    v_b.scheduled_at, v_b.scheduled_end_at, false, v_b.complaint, v_actor
  )
  returning id into v_visit;

  update public.booking_requests
     set status = 'confirmed',
         visit_id = v_visit,
         decided_by = v_actor,
         decided_at = now(),
         decision_note = p_note
   where id = p_booking_id;

  insert into public.audit_logs(actor_id, actor_role, action, entity_type, entity_id, before, after)
  values (
    v_actor, v_role, 'booking.decide', 'booking_requests', p_booking_id,
    jsonb_build_object('status', 'pending'),
    jsonb_build_object('status', 'confirmed', 'visit_id', v_visit, 'note', p_note)
  );

  return jsonb_build_object('visit_id', v_visit, 'client_id', v_client, 'pet_id', v_pet);
end;
$$;

revoke execute on function public.confirm_booking(uuid, text) from public, anon;
grant execute on function public.confirm_booking(uuid, text) to authenticated;
