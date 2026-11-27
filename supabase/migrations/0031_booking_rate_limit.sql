-- 0031 — limiter booking publik shared/persistent

create table if not exists public.booking_rate_limit_buckets (
  bucket_key text not null,
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0),
  expires_at timestamptz not null,
  primary key (bucket_key, window_start)
);

alter table public.booking_rate_limit_buckets enable row level security;
revoke all on table public.booking_rate_limit_buckets from anon, authenticated;
revoke all on table public.booking_rate_limit_buckets from public;

create or replace function app._check_booking_rate_limit(
  p_ip_digest text,
  p_phone_digest text,
  p_window_start timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
declare
  v_key text;
  v_limit integer;
  v_hits integer;
begin
  if p_ip_digest !~ '^[a-f0-9]{64}$' or p_phone_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Kunci limiter tidak valid' using errcode = '22023';
  end if;

  delete from public.booking_rate_limit_buckets
   where expires_at <= now();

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
     where bucket_key = v_key and window_start = p_window_start;
    if coalesce(v_hits, 0) >= v_limit then return false; end if;
  end loop;

  for v_key, v_limit in
    select * from (values
      ('ip:' || p_ip_digest, 5),
      ('phone:' || p_phone_digest, 3)
    ) as limits(bucket_key, max_hits)
  loop
    insert into public.booking_rate_limit_buckets(bucket_key, window_start, hits, expires_at)
    values (v_key, p_window_start, 1, p_window_start + interval '2 minutes')
    on conflict (bucket_key, window_start) do update
      set hits = booking_rate_limit_buckets.hits + 1;
  end loop;

  return true;
end;
$$;

create or replace function public.check_booking_rate_limit(
  p_ip_digest text,
  p_phone_digest text,
  p_window_start timestamptz
)
returns boolean
language sql
security invoker
set search_path = public, app, pg_temp
as $$
  select app._check_booking_rate_limit(p_ip_digest, p_phone_digest, p_window_start);
$$;

revoke execute on function app._check_booking_rate_limit(text, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.check_booking_rate_limit(text, text, timestamptz) from public;
grant execute on function public.check_booking_rate_limit(text, text, timestamptz) to anon, authenticated;
grant execute on function app._check_booking_rate_limit(text, text, timestamptz) to anon, authenticated, service_role;
