-- 0061 — Riwayat berat badan: sambungkan pet_weights ke aplikasi.
--
-- Tabel public.pet_weights sudah ada sejak 0002 ("pets.weight_kg hanyalah
-- salinan berat terakhir") tetapi belum pernah ditulis kode. Migrasi ini:
--   1. mengizinkan resepsionis mencatat berat (mereka boleh mengubah data hewan);
--   2. menambah RPC riwayat + nama pencatat (RLS staff hanya membuka baris sendiri
--      bagi non-admin, jadi join biasa akan menampilkan nama kosong);
--   3. mengisi riwayat lama dari vitals dan baseline hewan yang belum punya baris.

-- 1. Policy insert: resepsionis ikut mencatat berat.
alter policy pet_weights_insert on public.pet_weights
  with check ((select app.has_role(array['admin', 'vet', 'paramedic', 'receptionist'])));

-- 2. Riwayat untuk halaman admin & portal. Security definer agar nama staf bisa
--    dibaca (RLS staff membatasi non-admin ke barisnya sendiri), dengan penjaga
--    eksplisit: hanya staf atau pemilik hewan tersebut.
create or replace function public.list_pet_weights(p_pet_id uuid)
returns table (
  id uuid,
  weight_kg numeric,
  measured_at timestamptz,
  recorded_by_name text,
  recorded_by_role text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select w.id, w.weight_kg, w.measured_at, s.full_name, s.role
    from public.pet_weights w
    left join public.staff s on s.id = w.recorded_by
   where w.pet_id = p_pet_id
     and (app.is_staff() or app.owns_pet(p_pet_id))
   order by w.measured_at desc
   limit 100
$$;

comment on function public.list_pet_weights(uuid) is
  'Riwayat berat satu hewan (maks 100 baris terbaru) + nama/peran pencatat.';

revoke all on function public.list_pet_weights(uuid) from public, anon;
grant execute on function public.list_pet_weights(uuid) to authenticated, service_role;

-- 3a. Riwayat dari tanda vital yang sudah tercatat.
insert into public.pet_weights (pet_id, weight_kg, measured_at, recorded_by)
select v.pet_id, v.weight_kg, v.recorded_at, v.recorded_by
  from public.vitals v
 where v.weight_kg is not null
   and not exists (
     select 1 from public.pet_weights w
      where w.pet_id = v.pet_id
        and w.measured_at = v.recorded_at
   );

-- 3b. Baseline untuk hewan yang sama sekali belum punya riwayat.
insert into public.pet_weights (pet_id, weight_kg, measured_at, recorded_by)
select p.id, p.weight_kg, p.created_at, null
  from public.pets p
 where p.weight_kg is not null
   and not exists (
     select 1 from public.pet_weights w where w.pet_id = p.id
   );
