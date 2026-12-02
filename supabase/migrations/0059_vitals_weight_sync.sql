-- 0059: Berat dari triase ikut ke data hewan.
--
-- Sebelumnya berat di `vitals` tidak pernah disalin ke `pets.weight_kg`
-- (dipakai kalkulator dosis resep) maupun riwayat `pet_weights`, sehingga
-- dosis dihitung dari berat lama/kosong. Trigger di DB menutup semua jalur
-- penulisan vitals sekaligus.

create or replace function app.sync_pet_weight_from_vitals()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.weight_kg is null then
    return new;
  end if;
  update public.pets set weight_kg = new.weight_kg where id = new.pet_id;
  insert into public.pet_weights (pet_id, weight_kg, measured_at, recorded_by)
  values (new.pet_id, new.weight_kg, new.recorded_at, new.recorded_by);
  return new;
end;
$$;

revoke all on function app.sync_pet_weight_from_vitals() from public, anon, authenticated;

drop trigger if exists vitals_sync_pet_weight on public.vitals;
create trigger vitals_sync_pet_weight
  after insert on public.vitals
  for each row execute function app.sync_pet_weight_from_vitals();

-- Isi ulang dari vitals yang sudah ada: berat terakhir per hewan.
update public.pets p
set weight_kg = v.weight_kg
from (
  select distinct on (pet_id) pet_id, weight_kg
  from public.vitals
  where weight_kg is not null
  order by pet_id, recorded_at desc
) v
where p.id = v.pet_id;
