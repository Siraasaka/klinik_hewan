-- 0043 — satu policy per peran/aksi: pecah policy `for all` menjadi INSERT,
-- UPDATE, DELETE, lalu gabungkan policy yang bentrok pada aksi yang sama.
--
-- Sebelumnya setiap tabel punya policy `for all` (tulis) + policy SELECT
-- (baca). Untuk SELECT, Postgres mengevaluasi keduanya (permissive = OR),
-- sehingga `app.has_role()` berjalan dua kali per baris. Setelah dipecah,
-- SELECT hanya mengevaluasi satu policy baca; tulis tetap satu policy per
-- aksi. Semantik izin tidak berubah: `using` lama menjadi using UPDATE/DELETE,
-- `with check` lama menjadi with check INSERT/UPDATE.
--
-- `(select ...)` membungkus fungsi yang nilainya tetap per query agar planner
-- menjalankannya sekali (InitPlan), bukan per baris — pola yang sama dengan
-- 0032. Diakhiri dengan penggabungan tiga aksi yang masih punya dua policy.

-- ── Staf & pengaturan ───────────────────────────────────────────────────────
drop policy if exists staff_manage on public.staff;
create policy staff_insert on public.staff for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy staff_update on public.staff for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy staff_delete on public.staff for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

drop policy if exists clinic_settings_write on public.clinic_settings;
create policy clinic_settings_insert on public.clinic_settings for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy clinic_settings_update on public.clinic_settings for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy clinic_settings_delete on public.clinic_settings for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

-- ── Pemilik & hewan ─────────────────────────────────────────────────────────
drop policy if exists owners_staff on public.owners;
create policy owners_insert on public.owners for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'receptionist'])));
create policy owners_update on public.owners for update to authenticated using ((select app.is_staff())) with check ((select app.has_role(array['owner', 'admin', 'receptionist'])));
create policy owners_delete on public.owners for delete to authenticated using ((select app.is_staff()));

drop policy if exists owner_users_manage on public.owner_users;
create policy owner_users_insert on public.owner_users for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy owner_users_update on public.owner_users for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy owner_users_delete on public.owner_users for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

drop policy if exists pets_staff on public.pets;
create policy pets_insert on public.pets for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic'])));
create policy pets_update on public.pets for update to authenticated using ((select app.is_staff())) with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic'])));
create policy pets_delete on public.pets for delete to authenticated using ((select app.is_staff()));

-- ── Layanan & jadwal ────────────────────────────────────────────────────────
drop policy if exists services_write on public.services;
create policy services_insert on public.services for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy services_update on public.services for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy services_delete on public.services for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

drop policy if exists service_prices_write on public.service_prices;
create policy service_prices_insert on public.service_prices for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy service_prices_update on public.service_prices for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy service_prices_delete on public.service_prices for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

drop policy if exists doctor_schedules_write on public.doctor_schedules;
create policy doctor_schedules_insert on public.doctor_schedules for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy doctor_schedules_update on public.doctor_schedules for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy doctor_schedules_delete on public.doctor_schedules for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

drop policy if exists staff_time_off_write on public.staff_time_off;
create policy staff_time_off_insert on public.staff_time_off for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy staff_time_off_update on public.staff_time_off for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy staff_time_off_delete on public.staff_time_off for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

-- ── Kunjungan ───────────────────────────────────────────────────────────────
drop policy if exists visits_staff on public.visits;
create policy visits_insert on public.visits for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic'])));
create policy visits_update on public.visits for update to authenticated using ((select app.is_staff())) with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic'])));
create policy visits_delete on public.visits for delete to authenticated using ((select app.is_staff()));

-- ── Data klinis ─────────────────────────────────────────────────────────────
drop policy if exists diagnoses_write on public.diagnoses;
create policy diagnoses_insert on public.diagnoses for insert to authenticated with check ((select app.current_staff_role()) = 'vet');
create policy diagnoses_update on public.diagnoses for update to authenticated using ((select app.current_staff_role()) = 'vet') with check ((select app.current_staff_role()) = 'vet');
create policy diagnoses_delete on public.diagnoses for delete to authenticated using ((select app.current_staff_role()) = 'vet');

drop policy if exists treatments_write on public.treatments;
create policy treatments_insert on public.treatments for insert to authenticated with check ((select app.has_role(array['vet', 'paramedic'])));
create policy treatments_update on public.treatments for update to authenticated using ((select app.has_role(array['vet', 'paramedic']))) with check ((select app.has_role(array['vet', 'paramedic'])));
create policy treatments_delete on public.treatments for delete to authenticated using ((select app.has_role(array['vet', 'paramedic'])));

drop policy if exists vitals_write on public.vitals;
create policy vitals_insert on public.vitals for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy vitals_update on public.vitals for update to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy vitals_delete on public.vitals for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));

-- ── Farmasi ─────────────────────────────────────────────────────────────────
drop policy if exists drugs_write on public.drugs;
create policy drugs_insert on public.drugs for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy drugs_update on public.drugs for update to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy drugs_delete on public.drugs for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));

drop policy if exists drug_batches_write on public.drug_batches;
create policy drug_batches_insert on public.drug_batches for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy drug_batches_update on public.drug_batches for update to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy drug_batches_delete on public.drug_batches for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));

drop policy if exists prescriptions_write on public.prescriptions;
create policy prescriptions_insert on public.prescriptions for insert to authenticated with check ((select app.current_staff_role()) = 'vet');
create policy prescriptions_update on public.prescriptions for update to authenticated using ((select app.current_staff_role()) = 'vet') with check ((select app.current_staff_role()) = 'vet');
create policy prescriptions_delete on public.prescriptions for delete to authenticated using ((select app.current_staff_role()) = 'vet');

drop policy if exists prescription_items_write on public.prescription_items;
create policy prescription_items_insert on public.prescription_items for insert to authenticated with check ((select app.current_staff_role()) = 'vet');
create policy prescription_items_update on public.prescription_items for update to authenticated using ((select app.current_staff_role()) = 'vet') with check ((select app.current_staff_role()) = 'vet');
create policy prescription_items_delete on public.prescription_items for delete to authenticated using ((select app.current_staff_role()) = 'vet');

-- ── Kasir ───────────────────────────────────────────────────────────────────
drop policy if exists invoices_write on public.invoices;
create policy invoices_insert on public.invoices for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'receptionist'])));
create policy invoices_update on public.invoices for update to authenticated using ((select app.has_role(array['owner', 'admin', 'receptionist']))) with check ((select app.has_role(array['owner', 'admin', 'receptionist'])));
create policy invoices_delete on public.invoices for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'receptionist'])));

drop policy if exists invoice_items_write on public.invoice_items;
create policy invoice_items_insert on public.invoice_items for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'receptionist'])));
create policy invoice_items_update on public.invoice_items for update to authenticated using ((select app.has_role(array['owner', 'admin', 'receptionist']))) with check ((select app.has_role(array['owner', 'admin', 'receptionist'])));
create policy invoice_items_delete on public.invoice_items for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'receptionist'])));

-- ── Operasional ─────────────────────────────────────────────────────────────
drop policy if exists vaccine_programs_write on public.vaccine_programs;
create policy vaccine_programs_insert on public.vaccine_programs for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy vaccine_programs_update on public.vaccine_programs for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy vaccine_programs_delete on public.vaccine_programs for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

drop policy if exists vaccinations_write on public.vaccinations;
create policy vaccinations_insert on public.vaccinations for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy vaccinations_update on public.vaccinations for update to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy vaccinations_delete on public.vaccinations for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));

drop policy if exists kennels_write on public.kennels;
create policy kennels_insert on public.kennels for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy kennels_update on public.kennels for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy kennels_delete on public.kennels for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

drop policy if exists boarding_stays_write on public.boarding_stays;
create policy boarding_stays_insert on public.boarding_stays for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic'])));
create policy boarding_stays_update on public.boarding_stays for update to authenticated using ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic'])));
create policy boarding_stays_delete on public.boarding_stays for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic'])));

drop policy if exists grooming_write on public.grooming_bookings;
create policy grooming_insert on public.grooming_bookings for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'paramedic'])));
create policy grooming_update on public.grooming_bookings for update to authenticated using ((select app.has_role(array['owner', 'admin', 'receptionist', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'paramedic'])));
create policy grooming_delete on public.grooming_bookings for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'receptionist', 'paramedic'])));

-- ── Otomasi & sistem ────────────────────────────────────────────────────────
drop policy if exists notification_templates_write on public.notification_templates;
create policy notification_templates_insert on public.notification_templates for insert to authenticated with check ((select app.has_role(array['owner', 'admin'])));
create policy notification_templates_update on public.notification_templates for update to authenticated using ((select app.has_role(array['owner', 'admin']))) with check ((select app.has_role(array['owner', 'admin'])));
create policy notification_templates_delete on public.notification_templates for delete to authenticated using ((select app.has_role(array['owner', 'admin'])));

-- ── Sisa aksi dengan dua policy ─────────────────────────────────────────────
-- Pemilik hewan boleh membuat kunjungan berstatus 'booked' (portal); staf
-- boleh membuat status apa pun. Dulu dua policy INSERT terpisah.
drop policy if exists visits_insert on public.visits;
drop policy if exists visits_owner_book on public.visits;
create policy visits_insert on public.visits for insert to authenticated
  with check (
    (select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic']))
    or (app.owns_pet(pet_id) and status = 'booked')
  );

-- Staf mengubah data pemilik; pemilik mengubah barisnya sendiri.
drop policy if exists owners_update on public.owners;
drop policy if exists owners_self_update on public.owners;
create policy owners_update on public.owners for update to authenticated
  using ((select app.is_staff()) or id = (select app.current_owner_id()))
  with check ((select app.has_role(array['owner', 'admin', 'receptionist'])) or id = (select app.current_owner_id()));

-- Staf mengubah data hewan; pemilik mengubah hewannya sendiri.
drop policy if exists pets_update on public.pets;
drop policy if exists pets_owner_update on public.pets;
create policy pets_update on public.pets for update to authenticated
  using ((select app.is_staff()) or app.owns_pet(id))
  with check ((select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic'])) or app.owns_pet(id));
