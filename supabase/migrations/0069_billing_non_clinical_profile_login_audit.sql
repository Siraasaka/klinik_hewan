-- 0069 — Sisa medium Sesi 6.
--
-- * D6=B: kunjungan tidak ditutup saat dipindah ke modul non-klinis. Penanda
--   `visits.transferred_to` menyembunyikannya dari antrean klinis; modul
--   menutupnya ke `awaiting_payment` saat layanan selesai.
-- * Foto profil klien (`pets.photo_path` sudah ada): bucket privat 5 MB.
-- * Audit login gagal: RPC security-definer karena belum ada sesi auth.

alter table public.visits
  add column if not exists transferred_to text;

comment on column public.visits.transferred_to is
  'Nama modul tujuan saat kunjungan dipindah (grooming/vaksinasi/rawat inap). Null = di antrean klinis.';

create or replace view public.v_visit_queue
with (security_invoker = true)
as
select
  v.id,
  v.queue_number,
  v.queue_date,
  v.status,
  v.priority,
  v.chief_complaint,
  v.checked_in_at,
  p.name  as pet_name,
  p.species,
  c.full_name as client_name,
  c.phone      as client_phone,
  s.full_name  as doctor_name,
  v.pet_id,
  v.service_id,
  sv.name     as service_name,
  sv.category as service_category
from public.visits v
join public.pets p on p.id = v.pet_id
join public.clients c on c.id = v.client_id
left join public.staff s on s.id = v.doctor_id
left join public.services sv on sv.id = v.service_id
where v.status in ('checked_in', 'triaged', 'in_exam', 'treatment', 'awaiting_payment')
  and v.transferred_to is null;

comment on view public.v_visit_queue is
  'Antrean aktif; kunjungan yang sedang dipindah ke modul non-klinis tidak tampil
   sampai modul menutupnya ke awaiting_payment.';

alter table public.clients
  add column if not exists photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists profile_photos_read on storage.objects;
create policy profile_photos_read on storage.objects
  for select to authenticated
  using (bucket_id = 'profile-photos' and (select app.is_staff()));

drop policy if exists profile_photos_insert on storage.objects;
create policy profile_photos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-photos' and (select app.is_staff()));

-- Ganti foto memakai upsert ke path yang sama, jadi butuh policy UPDATE.
drop policy if exists profile_photos_update on storage.objects;
create policy profile_photos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-photos' and (select app.is_staff()))
  with check (bucket_id = 'profile-photos' and (select app.is_staff()));

-- Login gagal terjadi sebelum ada sesi, jadi insert audit_logs biasa ditolak
-- policy. RPC ini hanya menulis satu baris; tidak membaca data apa pun.
create or replace function public.log_failed_login(p_email text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.audit_logs (actor_role, action, entity_type, entity_id, after)
  values (
    'anon',
    'auth.login_failed',
    'auth',
    left(lower(coalesce(p_email, '')), 254),
    jsonb_build_object('email', left(lower(coalesce(p_email, '')), 254))
  );
$$;

revoke all on function public.log_failed_login(text) from public, anon, authenticated;
grant execute on function public.log_failed_login(text) to anon, authenticated;
