-- 0034 — resep tidak boleh diserahkan sebelum dosis disetujui dokter
-- Pemeriksaan sebelumnya hanya ada di TypeScript (assertAllItemsApproved),
-- sehingga pemanggilan RPC langsung oleh paramedis bisa melewatinya.

create or replace function app.guard_prescription_dispense()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'dispensed' and old.status is distinct from 'dispensed' then
    if exists (
      select 1 from public.prescription_items pi
       where pi.prescription_id = new.id
         and pi.approved_by is null
    ) then
      raise exception 'Resep belum disetujui dokter; dosis tersisa sebagai saran'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists prescriptions_guard_dispense on public.prescriptions;
create trigger prescriptions_guard_dispense
  before update on public.prescriptions
  for each row execute function app.guard_prescription_dispense();
