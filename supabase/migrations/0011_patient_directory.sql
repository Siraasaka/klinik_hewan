-- 0011 — Direktori pasien (hewan) untuk pencarian
--
-- Pasien adalah hewan. Pencarian dilakukan pada nama hewan, nama pemilik,
-- dan nomor telepon. View memakai security_invoker agar RLS tabel dasar
-- tetap berlaku (klien hanya melihat hewannya sendiri).

create extension if not exists pg_trgm;

create index if not exists owners_full_name_trgm
  on public.owners using gin (full_name gin_trgm_ops);

create index if not exists owners_phone_trgm
  on public.owners using gin (phone gin_trgm_ops);

create index if not exists pets_name_trgm
  on public.pets using gin (name gin_trgm_ops);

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
join public.owners o on o.id = p.owner_id;

comment on view public.v_patient_directory is
  'Satu baris per hewan dengan data pemilik dan ringkasan peringatan klinis.';

grant select on public.v_patient_directory to authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.v_patient_directory from authenticated, anon;
