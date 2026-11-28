-- 0040 — Kunci limiter booking publik dihitung di database
--
-- 0033 menerima p_ip_digest dan p_phone_digest dari pemanggil. RPC ini terbuka
-- untuk anon, jadi siapa pun bisa memanggil /rest/v1/rpc/create_booking dengan
-- 64 karakter hex acak baru di setiap permintaan: setiap request masuk bucket
-- berbeda dan limiter 3/menit/nomor tidak pernah tercapai.
--
-- Sekarang digest nomor dihitung di dalam fungsi dari p_phone (tidak bisa
-- dipalsukan). Digest IP tetap dikirim aplikasi karena PostgREST hanya melihat
-- koneksi dari server Next, bukan dari browser; menghitung IP di SQL akan
-- membuat semua pengunjung berbagi satu bucket. Risiko sisa (pemanggil langsung
-- memalsukan digest IP / merotasi nomor) dicatat di docs/AUDIT-KEAMANAN.md dan
-- perlu CAPTCHA/WAF sebelum go-live.
--
-- Batas format/panjang juga divalidasi di sini: zod hanya melindungi jalur
-- aplikasi, sedangkan PostgREST adalah batas kepercayaan sebenarnya.

drop function if exists public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text, text, text);

create or replace function public.create_booking(
  p_doctor_id uuid,
  p_service_id uuid,
  p_scheduled_at timestamptz,
  p_pet_name text,
  p_species text,
  p_owner_name text,
  p_phone text,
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
begin
  if p_ip_digest is null or p_ip_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Kunci limiter tidak valid' using errcode = '22023';
  end if;

  if p_owner_name is null or length(trim(p_owner_name)) < 2
     or length(p_owner_name) > 120 then
    raise exception 'Nama pemilik tidak valid' using errcode = '22023';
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

revoke execute on function public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text, text)
  from public;
grant execute on function public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text, text)
  to anon, authenticated;
