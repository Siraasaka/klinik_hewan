-- 0037 — Arsip pemilik (soft delete)
-- Pemilik dan hewannya disembunyikan dari daftar tanpa menghapus riwayat medis.

alter table public.owners
  add column if not exists archived_at timestamptz;

create index if not exists owners_active_idx
  on public.owners (archived_at)
  where archived_at is null;

-- View hanya menampilkan pemilik & hewan yang masih aktif.
create or replace view public.v_patient_directory
with (security_invoker = true)
as
select
  p.id            as pet_id,
  p.owner_id,
  p.name          as pet_name,
  p.species,
  p.breed,
  p.sex,
  p.birth_date,
  p.weight_kg,
  p.archived_at,
  o.full_name     as owner_name,
  o.phone         as owner_phone,
  (select count(*) from public.pet_allergies a
    where a.pet_id = p.id and a.active)::integer as allergy_count,
  (select count(*) from public.pet_conditions c
    where c.pet_id = p.id and c.active)::integer as condition_count,
  exists (select 1 from public.pet_allergies a
    where a.pet_id = p.id and a.active and a.severity = 'berat') as has_severe_allergy
from public.pets p
join public.owners o on o.id = p.owner_id
where p.archived_at is null
  and o.archived_at is null;
