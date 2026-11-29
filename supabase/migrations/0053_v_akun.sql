-- 0053 — Daftar akun + jenisnya untuk dilihat di Supabase Table Editor.
-- Auth → Users hanya menyimpan email/sandi; peran ada di public.staff
-- (pegawai) dan public.owner_users (klien). View ini menggabungkannya.
-- Hanya untuk dashboard: tidak bisa dibaca lewat API (anon/authenticated).

create or replace view public.v_akun as
select
  u.email,
  case
    when s.id is not null then
      case s.role
        when 'owner' then 'Owner'
        when 'admin' then 'Admin'
        when 'vet' then 'Dokter'
        when 'receptionist' then 'Resepsionis'
        when 'paramedic' then 'Paramedis'
      end
    when ou.owner_id is not null then 'Klien'
    else 'Klien (belum tertaut)'
  end as jenis,
  coalesce(s.full_name, o.full_name, u.raw_user_meta_data ->> 'full_name') as nama,
  coalesce(o.phone, s.phone, u.raw_user_meta_data ->> 'phone') as whatsapp,
  case when s.id is not null then s.active else true end as aktif,
  u.email_confirmed_at is not null as email_terverifikasi,
  u.last_sign_in_at as terakhir_masuk,
  u.created_at as dibuat,
  u.id as user_id
from auth.users u
left join public.staff s on s.id = u.id
left join public.owner_users ou on ou.user_id = u.id
left join public.owners o on o.id = ou.owner_id;

revoke all on public.v_akun from public, anon, authenticated;
