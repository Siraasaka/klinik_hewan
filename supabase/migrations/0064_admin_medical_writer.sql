-- 0064 — Admin sebagai penulis penuh rekam medis (D1=A, ADR 0009).
--
-- Admin boleh menulis SOAP, diagnosis, tindakan, resep, dan menyetujui dosis.
-- Dispense tetap dokter/paramedis (RPC `dispense_prescription` tidak diubah).
-- Rekam medis tetap append-only: "ubah" = baris versi baru dengan supersedes_id.

-- ── Medical records ─────────────────────────────────────────────────────────

alter policy medical_records_write on public.medical_records
  with check (
    (select app.current_staff_role()) in ('vet', 'admin')
    and author_id = (select auth.uid())
  );

-- ── Diagnoses ───────────────────────────────────────────────────────────────

alter policy diagnoses_insert on public.diagnoses
  with check ((select app.has_role(array['vet', 'admin'])));

alter policy diagnoses_update on public.diagnoses
  using ((select app.has_role(array['vet', 'admin'])))
  with check ((select app.has_role(array['vet', 'admin'])));

alter policy diagnoses_delete on public.diagnoses
  using ((select app.has_role(array['vet', 'admin'])));

-- ── Treatments ──────────────────────────────────────────────────────────────

alter policy treatments_insert on public.treatments
  with check ((select app.has_role(array['vet', 'paramedic', 'admin'])));

alter policy treatments_update on public.treatments
  using ((select app.has_role(array['vet', 'paramedic', 'admin'])))
  with check ((select app.has_role(array['vet', 'paramedic', 'admin'])));

alter policy treatments_delete on public.treatments
  using ((select app.has_role(array['vet', 'paramedic', 'admin'])));

-- ── Prescriptions ───────────────────────────────────────────────────────────

alter policy prescriptions_insert on public.prescriptions
  with check ((select app.has_role(array['vet', 'admin'])));

alter policy prescriptions_update on public.prescriptions
  using ((select app.has_role(array['vet', 'admin'])))
  with check ((select app.has_role(array['vet', 'admin'])));

alter policy prescriptions_delete on public.prescriptions
  using ((select app.has_role(array['vet', 'admin'])));

alter policy prescription_items_insert on public.prescription_items
  with check ((select app.has_role(array['vet', 'admin'])));

alter policy prescription_items_update on public.prescription_items
  using ((select app.has_role(array['vet', 'admin'])))
  with check ((select app.has_role(array['vet', 'admin'])));

alter policy prescription_items_delete on public.prescription_items
  using ((select app.has_role(array['vet', 'admin'])));

-- ── Approval dosis ──────────────────────────────────────────────────────────
-- Trigger lama hanya menerima approver berperan `vet`; admin ditambahkan.

create or replace function app.check_dose_approver()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.approved_by is not null and not exists (
    select 1
      from public.staff s
     where s.id = new.approved_by
       and s.active
       and s.role in ('vet', 'admin')
  ) then
    raise exception 'Dosis hanya boleh disetujui oleh dokter hewan atau admin aktif'
      using errcode = 'check_violation';
  end if;

  if new.approved_dose_mg is not null and new.approved_by is null then
    raise exception 'approved_dose_mg wajib disertai approved_by'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;
