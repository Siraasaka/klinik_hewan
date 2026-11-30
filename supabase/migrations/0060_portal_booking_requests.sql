-- 0060: Klien melihat permintaan booking miliknya di portal (halaman Booking).
--
-- booking_requests sengaja tanpa policy SELECT untuk klien (data publik memuat
-- nama & nomor orang lain). Fungsi ini hanya mengembalikan permintaan yang
-- email ATAU nomor WA-nya sama dengan data klien milik akun yang login.
-- Permintaan "confirmed" tidak dikembalikan: sudah menjadi kunjungan (visits)
-- dan tampil dari sana.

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
      on (c.email is not null and lower(b.email) = lower(c.email))
      or regexp_replace(b.phone, '[^0-9]', '', 'g') = regexp_replace(c.phone, '[^0-9]', '', 'g')
    left join public.services s on s.id = b.service_id
    left join public.staff d on d.id = b.doctor_id
   where cu.user_id = (select auth.uid())
     and b.status in ('pending', 'rejected', 'cancelled')
   order by b.scheduled_at desc
   limit 50;
$$;

revoke all on function public.my_booking_requests() from public, anon;
grant execute on function public.my_booking_requests() to authenticated;
