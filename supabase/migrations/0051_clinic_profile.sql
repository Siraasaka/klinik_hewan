-- 0051 — Profil klinik lengkap (Pengaturan → Profil) + gambar di Storage.

alter table public.clinic_settings
  add column if not exists maps_url          text,
  add column if not exists whatsapp          text,
  add column if not exists opening_hours     jsonb not null default '[]'::jsonb,
  add column if not exists socials           jsonb not null default '[]'::jsonb,
  add column if not exists logo_url          text,
  add column if not exists landing_photo_url text,
  add column if not exists favicon_url       text,
  add column if not exists app_icon_url      text;

alter table public.clinic_settings
  drop constraint if exists clinic_settings_json_shape,
  add constraint clinic_settings_json_shape
    check (jsonb_typeof(opening_hours) = 'array' and jsonb_typeof(socials) = 'array');

-- Landing dibuka tanpa login: kolom publik saja, tanpa pajak/catatan internal.
create or replace view public.v_public_clinic
with (security_invoker = false) as
select name, tagline, address, maps_url, phone, whatsapp, email,
       opening_hours, socials, logo_url, landing_photo_url, favicon_url, app_icon_url
from public.clinic_settings
where id = 1;

grant select on public.v_public_clinic to anon, authenticated;

-- Bucket gambar publik: PNG/JPEG/WebP ≤ 2 MB (SVG ditolak, bisa memuat script).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clinic-assets', 'clinic-assets', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists clinic_assets_write on storage.objects;
create policy clinic_assets_write on storage.objects for insert to authenticated
  with check (bucket_id = 'clinic-assets' and (select app.has_role(array['owner', 'admin'])));

drop policy if exists clinic_assets_update on storage.objects;
create policy clinic_assets_update on storage.objects for update to authenticated
  using (bucket_id = 'clinic-assets' and (select app.has_role(array['owner', 'admin'])));

drop policy if exists clinic_assets_delete on storage.objects;
create policy clinic_assets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'clinic-assets' and (select app.has_role(array['owner', 'admin'])));
