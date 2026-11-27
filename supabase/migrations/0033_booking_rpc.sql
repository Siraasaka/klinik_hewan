-- 0033 — booking publik lewat RPC atomik; anon tidak lagi menulis tabel langsung

-- ── 1. Limiter: jendela waktu dihitung server, bukan dikirim pemanggil ───────
-- Versi 0031 menerima p_window_start dari klien: kirim nilai berbeda tiap
-- request → bucket baru → limiter selalu lolos.
drop function if exists public.check_booking_rate_limit(text, text, timestamptz);
drop function if exists app._check_booking_rate_limit(text, text, timestamptz);

create or replace function app._check_booking_rate_limit(
  p_ip_digest text,
  p_phone_digest text
)
returns boolean
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
declare
  v_key    text;
  v_limit  integer;
  v_hits   integer;
  v_window timestamptz := date_trunc('minute', now());
begin
  if p_ip_digest !~ '^[a-f0-9]{64}$' or p_phone_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Kunci limiter tidak valid' using errcode = '22023';
  end if;

  delete from public.booking_rate_limit_buckets where expires_at <= now();

  for v_key, v_limit in
    select * from (values
      ('ip:' || p_ip_digest, 5),
      ('phone:' || p_phone_digest, 3)
    ) as limits(bucket_key, max_hits)
  loop
    perform pg_advisory_xact_lock(hashtextextended(v_key, 0));
  end loop;

  for v_key, v_limit in
    select * from (values
      ('ip:' || p_ip_digest, 5),
      ('phone:' || p_phone_digest, 3)
    ) as limits(bucket_key, max_hits)
  loop
    select hits into v_hits
      from public.booking_rate_limit_buckets
     where bucket_key = v_key and window_start = v_window;
    if coalesce(v_hits, 0) >= v_limit then return false; end if;
  end loop;

  for v_key, v_limit in
    select * from (values
      ('ip:' || p_ip_digest, 5),
      ('phone:' || p_phone_digest, 3)
    ) as limits(bucket_key, max_hits)
  loop
    insert into public.booking_rate_limit_buckets(bucket_key, window_start, hits, expires_at)
    values (v_key, v_window, 1, v_window + interval '2 minutes')
    on conflict (bucket_key, window_start) do update
      set hits = booking_rate_limit_buckets.hits + 1;
  end loop;

  return true;
end;
$$;

revoke execute on function app._check_booking_rate_limit(text, text) from public, anon, authenticated;
grant execute on function app._check_booking_rate_limit(text, text) to service_role;

-- ── 2. Satu-satunya pintu masuk booking publik ──────────────────────────────
-- Sebelumnya anon punya INSERT langsung pada booking_requests: limiter, jendela
-- 60 hari, jam praktik, dan jam libur semuanya bisa dilewati dari PostgREST.
create or replace function public.create_booking(
  p_doctor_id uuid,
  p_service_id uuid,
  p_scheduled_at timestamptz,
  p_pet_name text,
  p_species text,
  p_owner_name text,
  p_phone text,
  p_complaint text,
  p_ip_digest text,
  p_phone_digest text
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
begin
  v_local := p_scheduled_at at time zone 'Asia/Jakarta';

  if p_scheduled_at < now() + interval '30 minutes' then
    raise exception 'Waktu tersebut sudah lewat atau terlalu dekat. Pilih jam lain.'
      using errcode = 'check_violation';
  end if;

  if v_local::date < v_today or v_local::date > v_today + 60 then
    raise exception 'Tanggal di luar jendela booking (maksimal 60 hari).'
      using errcode = 'check_violation';
  end if;

  -- Slot harus persis salah satu slot pada jadwal mingguan dokter.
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

  if not app._check_booking_rate_limit(p_ip_digest, p_phone_digest) then
    raise exception 'Terlalu banyak permintaan booking. Coba lagi nanti.'
      using errcode = 'check_violation';
  end if;

  for v_attempt in 1..3 loop
    v_reference := 'BK-' || to_char(v_local, 'YYYYMMDD') || '-' ||
                   upper(substr(md5(random()::text), 1, 6));
    begin
      insert into public.booking_requests(
        reference, doctor_id, service_id, scheduled_at, scheduled_end_at,
        pet_name, species, owner_name, phone, complaint, status
      ) values (
        v_reference, p_doctor_id, p_service_id, p_scheduled_at, v_end,
        p_pet_name, p_species, p_owner_name, p_phone, p_complaint, 'pending'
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

revoke insert on table public.booking_requests from anon;
revoke execute on function public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text, text, text) from public;
grant execute on function public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text, text, text) to anon, authenticated;

-- ── 3. Konfirmasi booking dalam satu transaksi ──────────────────────────────
-- Dulu: insert owner → insert pet → insert visit → update booking (4 transaksi).
-- Gagal di langkah terakhir meninggalkan visit yatim yang mengunci slot dokter.
create or replace function public.confirm_booking(
  p_booking_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
declare
  v_actor  uuid := auth.uid();
  v_role   text;
  v_b      public.booking_requests;
  v_owner  uuid;
  v_pet    uuid;
  v_visit  uuid;
begin
  select s.role into v_role from public.staff s where s.id = v_actor and s.active;
  if v_role is null or v_role not in ('owner', 'admin', 'receptionist') then
    raise exception 'Hanya owner/admin/resepsionis aktif yang boleh mengonfirmasi booking'
      using errcode = 'insufficient_privilege';
  end if;

  select * into v_b from public.booking_requests where id = p_booking_id for update;
  if not found then
    raise exception 'Permintaan booking tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if v_b.status <> 'pending' then
    raise exception 'Permintaan sudah diputuskan' using errcode = 'check_violation';
  end if;

  select id into v_owner
    from public.owners
   where regexp_replace(phone, '[^0-9]', '', 'g') = regexp_replace(v_b.phone, '[^0-9]', '', 'g')
   order by created_at, id
   limit 1;

  if v_owner is null then
    insert into public.owners (full_name, phone) values (v_b.owner_name, v_b.phone)
    returning id into v_owner;
  end if;

  select id into v_pet
    from public.pets
   where owner_id = v_owner and lower(name) = lower(v_b.pet_name)
   order by created_at, id
   limit 1;

  if v_pet is null then
    insert into public.pets (owner_id, name, species, sex)
    values (v_owner, v_b.pet_name, v_b.species, 'tidak_diketahui')
    returning id into v_pet;
  end if;

  insert into public.visits(
    pet_id, owner_id, doctor_id, service_id, status, source,
    scheduled_at, scheduled_end_at, priority, chief_complaint, created_by
  ) values (
    v_pet, v_owner, v_b.doctor_id, v_b.service_id, 'confirmed', 'public',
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

  return jsonb_build_object('visit_id', v_visit, 'owner_id', v_owner, 'pet_id', v_pet);
end;
$$;

revoke execute on function public.confirm_booking(uuid, text) from public, anon;
grant execute on function public.confirm_booking(uuid, text) to authenticated;
