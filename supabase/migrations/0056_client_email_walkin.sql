-- 0056 — Email wajib untuk klien + layanan wajib saat check-in antrean.
--
-- * clients.email: backfill placeholder, lalu NOT NULL + tidak boleh kosong.
--   Sengaja tanpa indeks unik: data lama bisa punya email ganda.
-- * booking_requests.email: email pemesan ikut tersimpan sejak request.
-- * create_booking / confirm_booking: pakai nama klien (bukan owner) dan
--   email; klien baru dari booking tidak pernah lahir tanpa email.
-- * link_client_portal: placeholder diganti email akun portal sungguhan.
-- * v_confirmed_visits: tambah service_id/service_name agar check-in tahu
--   apakah booking sudah punya layanan.

-- 1. Email klien
update public.clients
   set email = 'noemail+' || id || '@placeholder.local'
 where email is null or btrim(email) = '';

alter table public.clients alter column email set not null;

alter table public.clients drop constraint if exists clients_email_not_blank;
alter table public.clients
  add constraint clients_email_not_blank check (btrim(email) <> '');

-- 2. Email permintaan booking
alter table public.booking_requests add column if not exists email text;

update public.booking_requests
   set email = 'noemail+' || id || '@placeholder.local'
 where email is null or btrim(email) = '';

alter table public.booking_requests alter column email set not null;

alter table public.booking_requests drop constraint if exists booking_requests_email_not_blank;
alter table public.booking_requests
  add constraint booking_requests_email_not_blank check (btrim(email) <> '');

-- 3. Tautan portal mengganti email placeholder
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
    raise exception 'Akun itu sudah tertaut ke klien lain' using errcode = '23505';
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

-- 4. create_booking: tambah p_email
drop function if exists public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text, text);

create or replace function public.create_booking(
  p_doctor_id uuid,
  p_service_id uuid,
  p_scheduled_at timestamptz,
  p_pet_name text,
  p_species text,
  p_client_name text,
  p_phone text,
  p_email text,
  p_complaint text,
  p_ip_digest text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $function$
declare
  v_local      timestamp;
  v_today      date := (now() at time zone 'Asia/Jakarta')::date;
  v_minutes    integer;
  v_end        timestamptz;
  v_reference  text;
  v_id         uuid;
  v_attempt    integer;
  v_phone_digest text;
begin
  if p_ip_digest is null or p_ip_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Kunci limiter tidak valid' using errcode = '22023';
  end if;

  if p_client_name is null or length(trim(p_client_name)) < 2
     or length(p_client_name) > 120 then
    raise exception 'Nama klien tidak valid' using errcode = '22023';
  end if;

  if p_email is null or btrim(p_email) = ''
     or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Email tidak valid' using errcode = '22023';
  end if;

  if p_pet_name is null or length(trim(p_pet_name)) < 2
     or length(p_pet_name) > 80 then
    raise exception 'Nama hewan tidak valid' using errcode = '22023';
  end if;

  if p_phone is null
     or regexp_replace(p_phone, '[^0-9]', '', 'g') !~ '^[0-9]{8,15}$' then
    raise exception 'Nomor telepon tidak valid' using errcode = '22023';
  end if;

  if length(coalesce(p_complaint, '')) > 300 then
    raise exception 'Keluhan maksimal 300 karakter' using errcode = '22023';
  end if;

  v_local := p_scheduled_at at time zone 'Asia/Jakarta';

  if p_scheduled_at < now() + interval '30 minutes' then
    raise exception 'Waktu tersebut sudah lewat atau terlalu dekat. Pilih jam lain.'
      using errcode = 'check_violation';
  end if;

  if v_local::date < v_today or v_local::date > v_today + 60 then
    raise exception 'Tanggal di luar jendela booking (maksimal 60 hari).'
      using errcode = 'check_violation';
  end if;

  select ds.slot_minutes
    into v_minutes
    from public.doctor_schedules ds
   where ds.staff_id = p_doctor_id
     and ds.active
     and ds.weekday = extract(dow from v_local)::integer
     and v_local::time >= ds.start_time
     and v_local::time < ds.end_time
     and v_local::time + make_interval(mins => ds.slot_minutes) <= ds.end_time
     and extract(epoch from v_local::time)::bigint % (ds.slot_minutes * 60)
         = extract(epoch from ds.start_time)::bigint % (ds.slot_minutes * 60)
   order by ds.slot_minutes
   limit 1;

  if v_minutes is null then
    raise exception 'Jam tersebut tidak ada pada jadwal dokter.'
      using errcode = 'check_violation';
  end if;

  v_end := p_scheduled_at + make_interval(mins => v_minutes);

  if exists (
    select 1 from public.staff_time_off t
     where t.staff_id = p_doctor_id
       and t.starts_at < v_end
       and t.ends_at > p_scheduled_at
  ) then
    raise exception 'Dokter tidak praktik pada jam tersebut.'
      using errcode = 'check_violation';
  end if;

  v_phone_digest := encode(
    extensions.digest('phone:' || regexp_replace(p_phone, '[^0-9]', '', 'g'), 'sha256'),
    'hex'
  );

  if not app._check_booking_rate_limit(p_ip_digest, v_phone_digest) then
    raise exception 'Terlalu banyak permintaan booking. Coba lagi nanti.'
      using errcode = 'check_violation';
  end if;

  for v_attempt in 1..3 loop
    v_reference := 'BK-' || to_char(v_local, 'YYYYMMDD') || '-' ||
                   upper(substr(md5(random()::text), 1, 6));
    begin
      insert into public.booking_requests(
        reference, doctor_id, service_id, scheduled_at, scheduled_end_at,
        pet_name, species, client_name, phone, email, complaint, status
      ) values (
        v_reference, p_doctor_id, p_service_id, p_scheduled_at, v_end,
        p_pet_name, p_species, p_client_name, p_phone, lower(trim(p_email)),
        p_complaint, 'pending'
      )
      returning id into v_id;

      return jsonb_build_object('id', v_id, 'reference', v_reference);
    exception when unique_violation then
      if exists (
        select 1 from public.booking_requests b
         where b.doctor_id = p_doctor_id
           and b.scheduled_at = p_scheduled_at
           and b.status = 'pending'
      ) then
        raise exception 'Slot tersebut baru saja diambil orang lain. Pilih jam lain.'
          using errcode = 'unique_violation';
      end if;
    end;
  end loop;

  raise exception 'Gagal membuat nomor booking. Coba lagi.'
    using errcode = 'check_violation';
end;
$function$;

grant execute on function public.create_booking(
  uuid, uuid, timestamptz, text, text, text, text, text, text, text
) to anon, authenticated, service_role;

-- 5. confirm_booking: klien baru selalu punya email
create or replace function public.confirm_booking(p_booking_id uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $function$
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

  select id into v_client
    from public.clients
   where regexp_replace(phone, '[^0-9]', '', 'g') = regexp_replace(v_b.phone, '[^0-9]', '', 'g')
   order by created_at, id
   limit 1;

  if v_client is null then
    insert into public.clients (full_name, phone, email)
    values (v_b.client_name, v_b.phone, v_b.email)
    returning id into v_client;
  end if;

  select id into v_pet
    from public.pets
   where client_id = v_client and lower(name) = lower(v_b.pet_name)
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
$function$;

-- 6. v_confirmed_visits + layanan (kolom baru di akhir, urutan lama tetap)
create or replace view public.v_confirmed_visits as
select
  v.id,
  v.scheduled_at,
  v.chief_complaint,
  v.priority,
  v.pet_id,
  v.client_id,
  p.name as pet_name,
  p.species,
  o.full_name as client_name,
  o.phone as client_phone,
  s.full_name as doctor_name,
  v.service_id,
  sv.name as service_name
from public.visits v
  join public.pets p on p.id = v.pet_id
  join public.clients o on o.id = v.client_id
  left join public.staff s on s.id = v.doctor_id
  left join public.services sv on sv.id = v.service_id
where v.status = 'confirmed';
