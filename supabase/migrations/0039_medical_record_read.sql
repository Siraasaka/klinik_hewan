-- 0039 — Manajemen boleh membaca rekam medis; menulis tetap dokter.
-- Sejalan dengan menu Rekam medis untuk owner/admin (read-only).

drop policy if exists medical_records_read on public.medical_records;
create policy medical_records_read on public.medical_records
  for select to authenticated
  using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));

drop policy if exists diagnoses_read on public.diagnoses;
create policy diagnoses_read on public.diagnoses
  for select to authenticated
  using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));

drop policy if exists treatments_read on public.treatments;
create policy treatments_read on public.treatments
  for select to authenticated
  using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
