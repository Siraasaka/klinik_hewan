-- 0046 — evaluasi helper RLS sekali per query, bukan per baris.
--
-- `app.has_role()` / `app.is_staff()` / `app.current_owner_id()` adalah SQL
-- STABLE yang memanggil `auth.uid()` lalu membaca `staff`/`owner_users`. Ditulis
-- sebagai `(select ...)` Postgres menjadikannya InitPlan: satu lookup per query.
-- Tanpa itu, qual dipanggil per baris sehingga `select ... from v_drug_stock`
-- berubah linear terhadap jumlah batch + pergerakan stok (ukur: 1000 batch /
-- 20k pergerakan 1.969 ms → 18 ms). Semantik izin tidak berubah.
--
-- `app.owns_pet(kolom)` sengaja dibiarkan: argumennya per baris, tidak bisa
-- dijadikan InitPlan.

alter policy boarding_logs_insert on public.boarding_logs
  with check ((select app.has_role(array['owner','admin','vet','paramedic'])));

alter policy boarding_logs_read on public.boarding_logs
  using ((select app.is_staff()) or exists (
    select 1 from public.boarding_stays b
    where b.id = boarding_logs.stay_id and app.owns_pet(b.pet_id)
  ));

alter policy boarding_stays_read on public.boarding_stays
  using ((select app.is_staff()) or app.owns_pet(pet_id));

alter policy booking_requests_decide on public.booking_requests
  using ((select app.has_role(array['owner','admin','receptionist'])))
  with check ((select app.has_role(array['owner','admin','receptionist'])));

alter policy booking_requests_insert on public.booking_requests
  with check ((select app.has_role(array['owner','admin','receptionist'])));

alter policy booking_requests_staff_read on public.booking_requests
  using ((select app.is_staff()));

alter policy drug_batches_read on public.drug_batches
  using ((select app.has_role(array['owner','admin','vet','paramedic'])));

alter policy drugs_read on public.drugs
  using ((select app.has_role(array['owner','admin','vet','paramedic'])));

alter policy grooming_read on public.grooming_bookings
  using ((select app.is_staff()) or app.owns_pet(pet_id));

alter policy invoice_items_read on public.invoice_items
  using (exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and ((select app.has_role(array['owner','admin','receptionist']))
           or i.owner_id = (select app.current_owner_id()))
  ));

alter policy invoices_read on public.invoices
  using ((select app.has_role(array['owner','admin','receptionist']))
         or owner_id = (select app.current_owner_id()));

alter policy kennels_read on public.kennels
  using ((select app.is_staff()));

alter policy notification_logs_insert on public.notification_logs
  with check ((select app.is_staff()));

alter policy notification_logs_read on public.notification_logs
  using ((select app.has_role(array['owner','admin','receptionist'])));

alter policy notification_outbox_insert on public.notification_outbox
  with check ((select app.is_staff()));

alter policy notification_outbox_read on public.notification_outbox
  using ((select app.has_role(array['owner','admin','receptionist'])));

alter policy notification_templates_read on public.notification_templates
  using ((select app.is_staff()));

alter policy payments_read on public.payments
  using (exists (
    select 1 from public.invoices i
    where i.id = payments.invoice_id
      and ((select app.has_role(array['owner','admin','receptionist']))
           or i.owner_id = (select app.current_owner_id()))
  ));

alter policy pet_allergies_read on public.pet_allergies
  using ((select app.is_staff()) or app.owns_pet(pet_id));

alter policy pet_conditions_read on public.pet_conditions
  using ((select app.is_staff()) or app.owns_pet(pet_id));

alter policy pet_weights_read on public.pet_weights
  using ((select app.is_staff()) or app.owns_pet(pet_id));

alter policy prescription_items_read on public.prescription_items
  using (exists (
    select 1 from public.prescriptions p
    where p.id = prescription_items.prescription_id
      and ((select app.has_role(array['owner','admin','vet','paramedic','receptionist']))
           or app.owns_pet(p.pet_id))
  ));

alter policy prescriptions_read on public.prescriptions
  using ((select app.has_role(array['owner','admin','vet','paramedic','receptionist']))
         or app.owns_pet(pet_id));

alter policy staff_time_off_read on public.staff_time_off
  using ((select app.is_staff()));

alter policy stock_movements_insert on public.stock_movements
  with check ((select app.has_role(array['owner','admin','vet','paramedic'])));

alter policy stock_movements_read on public.stock_movements
  using ((select app.has_role(array['owner','admin','vet','paramedic'])));

alter policy vaccinations_read on public.vaccinations
  using ((select app.is_staff()) or app.owns_pet(pet_id));

alter policy vitals_read on public.vitals
  using ((select app.has_role(array['owner','admin','vet','paramedic']))
         or app.owns_pet(pet_id));
