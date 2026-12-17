create or replace view public.v_patient_directory
with (security_invoker = true)
as
select
  p.id            as pet_id,
  p.client_id,
  p.name          as pet_name,
  p.species,
  p.breed,
  p.sex,
  p.birth_date,
  p.weight_kg,
  p.archived_at,
  c.full_name     as client_name,
  c.phone         as client_phone,
  (select count(*) from public.pet_allergies a
    where a.pet_id = p.id and a.active)::integer as allergy_count,
  (select count(*) from public.pet_conditions cnd
    where cnd.pet_id = p.id and cnd.active)::integer as condition_count,
  exists (select 1 from public.pet_allergies a
    where a.pet_id = p.id and a.active and a.severity = 'berat') as has_severe_allergy,
  c.email         as client_email
from public.pets p
join public.clients c on c.id = p.client_id
where p.archived_at is null
  and c.archived_at is null;

comment on view public.v_patient_directory is
  'Satu baris per hewan aktif dengan data klien dan ringkasan peringatan klinis.';

grant select on public.v_patient_directory to authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.v_patient_directory from authenticated, anon;
