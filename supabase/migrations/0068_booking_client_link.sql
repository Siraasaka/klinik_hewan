-- 0068: Booking portal terikat akun klien (D5 hibrida).
--
-- Booking anonim tetap berjalan seperti sebelumnya (client_id null). Bila
-- request membawa sesi klien, create_booking mengisi client_id dari auth.uid()
-- — bukan dari argumen pemanggil, jadi tidak bisa dipalsukan. Fungsi portal
-- memakai FK client_id untuk data baru; email/nomor hanya cadangan data lama.

alter table public.booking_requests
  add column if not exists client_id uuid references public.clients (id) on delete set null;

create index if not exists booking_requests_client_idx
  on public.booking_requests (client_id, scheduled_at desc)
  where client_id is not null;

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
set search_path = public, app, pg_temp
as $$
declare
  v_local      timestamp;
  v_today      date := (now() at time zone 'Asia/Jakarta')::date;
  v_minutes    integer;
  v_end        timestamptz;
  v_reference  text;
  v_id         uuid;
  v_attempt    integer;
  v_phone_digest text;
  v_client_id  uuid;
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

  -- Hanya sesi klien yang tertaut yang mengisi client_id. Staf/anon tetap null.
  select cu.client_id into v_client_id
    from public.client_users cu
   where cu.user_id = (select auth.uid());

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
        pet_name, species, client_name, phone, email, complaint, status, client_id
      ) values (
        v_reference, p_doctor_id, p_service_id, p_scheduled_at, v_end,
        p_pet_name, p_species, p_client_name, p_phone, lower(trim(p_email)),
        p_complaint, 'pending', v_client_id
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
$$;

create or replace function public.my_booking_requests()
returns table (
  id uuid,
  reference text,
  scheduled_at timestamptz,
  pet_name text,
  service_name text,
  doctor_name text,
  status text,
  decision_note text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select b.id, b.reference, b.scheduled_at, b.pet_name, s.name, d.full_name,
         b.status, b.decision_note, b.created_at
    from public.client_users cu
    join public.clients c on c.id = cu.client_id
    join public.booking_requests b
      on b.client_id = cu.client_id
      or (
        b.client_id is null
        and (
          (c.email is not null and lower(b.email) = lower(c.email))
          or regexp_replace(b.phone, '[^0-9]', '', 'g')
             = regexp_replace(c.phone, '[^0-9]', '', 'g')
        )
      )
    left join public.services s on s.id = b.service_id
    left join public.staff d on d.id = b.doctor_id
   where cu.user_id = (select auth.uid())
     and b.status in ('pending', 'rejected', 'cancelled')
   order by b.scheduled_at desc
   limit 50;
$$;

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

  -- Booking dari portal sudah terikat klien; data lama dicocokkan lewat nomor.
  v_client := v_b.client_id;
  if v_client is null then
    select id into v_client
      from public.clients
     where regexp_replace(phone, '[^0-9]', '', 'g')
           = regexp_replace(v_b.phone, '[^0-9]', '', 'g')
     order by created_at, id
     limit 1;
  end if;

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
$$;

revoke execute on function public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text, text, text)
  from public;
grant execute on function public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text, text, text)
  to anon, authenticated;
revoke all on function public.my_booking_requests() from public, anon;
grant execute on function public.my_booking_requests() to authenticated;
revoke execute on function public.confirm_booking(uuid, text) from public, anon;
grant execute on function public.confirm_booking(uuid, text) to authenticated;
