-- 0008 — RLS: helper peran + policy per tabel
--
-- Prinsip:
--   1. Staff melihat data operasional sesuai peran.
--   2. Klien hanya melihat data miliknya sendiri (lewat owner_users).
--   3. Data medis detail hanya untuk dokter & paramedis.
--   4. Tabel sistem (webhook) hanya untuk service role.

-- ── Helper ──────────────────────────────────────────────────────────────────

create or replace function app.current_staff_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.role
    from public.staff s
   where s.id = auth.uid()
     and s.active
$$;

create or replace function app.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select app.current_staff_role() is not null;
$$;

create or replace function app.has_role(roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select app.current_staff_role() = any (roles);
$$;

create or replace function app.current_owner_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select ou.owner_id
    from public.owner_users ou
   where ou.user_id = auth.uid()
$$;

create or replace function app.owns_pet(p_pet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.pets p
      join public.owner_users ou on ou.owner_id = p.owner_id
     where p.id = p_pet_id
       and ou.user_id = auth.uid()
  );
$$;

grant usage on schema app to anon, authenticated, service_role;
grant execute on all functions in schema app to anon, authenticated, service_role;

-- Aktifkan RLS di semua tabel public.
do $$
declare
  t record;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end;
$$;

-- ── Staf & pengaturan ───────────────────────────────────────────────────────

create policy staff_read_self on public.staff
  for select to authenticated
  using (id = auth.uid() or app.has_role(array['owner', 'admin']));

create policy staff_manage on public.staff
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

create policy clinic_settings_read on public.clinic_settings
  for select to authenticated
  using (true);

create policy clinic_settings_write on public.clinic_settings
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

-- ── Pemilik & hewan ─────────────────────────────────────────────────────────

create policy owners_staff on public.owners
  for all to authenticated
  using (app.is_staff())
  with check (app.has_role(array['owner', 'admin', 'receptionist']));

create policy owners_self_read on public.owners
  for select to authenticated
  using (id = app.current_owner_id());

create policy owners_self_update on public.owners
  for update to authenticated
  using (id = app.current_owner_id())
  with check (id = app.current_owner_id());

create policy owner_users_read on public.owner_users
  for select to authenticated
  using (user_id = auth.uid() or app.has_role(array['owner', 'admin']));

create policy owner_users_manage on public.owner_users
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

create policy pets_staff on public.pets
  for all to authenticated
  using (app.is_staff())
  with check (app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic']));

create policy pets_owner_read on public.pets
  for select to authenticated
  using (app.owns_pet(id));

create policy pets_owner_update on public.pets
  for update to authenticated
  using (app.owns_pet(id))
  with check (app.owns_pet(id));

create policy pet_weights_read on public.pet_weights
  for select to authenticated
  using (app.is_staff() or app.owns_pet(pet_id));

create policy pet_weights_write on public.pet_weights
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy pet_allergies_read on public.pet_allergies
  for select to authenticated
  using (app.is_staff() or app.owns_pet(pet_id));

create policy pet_allergies_write on public.pet_allergies
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy pet_conditions_read on public.pet_conditions
  for select to authenticated
  using (app.is_staff() or app.owns_pet(pet_id));

create policy pet_conditions_write on public.pet_conditions
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

-- ── Layanan & jadwal ────────────────────────────────────────────────────────

create policy services_read on public.services
  for select to authenticated
  using (true);

create policy services_write on public.services
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

create policy service_prices_read on public.service_prices
  for select to authenticated
  using (true);

create policy service_prices_write on public.service_prices
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

create policy doctor_schedules_read on public.doctor_schedules
  for select to authenticated
  using (true);

create policy doctor_schedules_write on public.doctor_schedules
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

create policy staff_time_off_read on public.staff_time_off
  for select to authenticated
  using (app.is_staff());

create policy staff_time_off_write on public.staff_time_off
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

-- ── Kunjungan ───────────────────────────────────────────────────────────────

create policy visits_staff on public.visits
  for all to authenticated
  using (app.is_staff())
  with check (app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic']));

create policy visits_owner_read on public.visits
  for select to authenticated
  using (app.owns_pet(pet_id));

create policy visits_owner_book on public.visits
  for insert to authenticated
  with check (app.owns_pet(pet_id) and status = 'booked');

-- ── Data klinis ─────────────────────────────────────────────────────────────

create policy vitals_read on public.vitals
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']) or app.owns_pet(pet_id));

create policy vitals_write on public.vitals
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

-- Rekam medis: hanya dokter & paramedis yang boleh membaca detail klinis.
create policy medical_records_read on public.medical_records
  for select to authenticated
  using (app.has_role(array['vet', 'paramedic']));

create policy medical_records_write on public.medical_records
  for insert to authenticated
  with check (app.current_staff_role() = 'vet' and author_id = auth.uid());

-- Tanpa policy UPDATE/DELETE: perubahan hanya lewat trigger supersede.

create policy diagnoses_read on public.diagnoses
  for select to authenticated
  using (app.has_role(array['vet', 'paramedic']));

create policy diagnoses_write on public.diagnoses
  for all to authenticated
  using (app.current_staff_role() = 'vet')
  with check (app.current_staff_role() = 'vet');

create policy treatments_read on public.treatments
  for select to authenticated
  using (app.has_role(array['vet', 'paramedic']));

create policy treatments_write on public.treatments
  for all to authenticated
  using (app.has_role(array['vet', 'paramedic']))
  with check (app.has_role(array['vet', 'paramedic']));

-- ── Farmasi ─────────────────────────────────────────────────────────────────

create policy drugs_read on public.drugs
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy drugs_write on public.drugs
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy drug_batches_read on public.drug_batches
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy drug_batches_write on public.drug_batches
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy stock_movements_read on public.stock_movements
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy stock_movements_insert on public.stock_movements
  for insert to authenticated
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy prescriptions_read on public.prescriptions
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic', 'receptionist']) or app.owns_pet(pet_id));

create policy prescriptions_write on public.prescriptions
  for all to authenticated
  using (app.current_staff_role() = 'vet')
  with check (app.current_staff_role() = 'vet');

create policy prescription_items_read on public.prescription_items
  for select to authenticated
  using (
    exists (
      select 1 from public.prescriptions p
       where p.id = prescription_items.prescription_id
         and (app.has_role(array['owner', 'admin', 'vet', 'paramedic', 'receptionist'])
              or app.owns_pet(p.pet_id))
    )
  );

create policy prescription_items_write on public.prescription_items
  for all to authenticated
  using (app.current_staff_role() = 'vet')
  with check (app.current_staff_role() = 'vet');

-- ── Kasir ───────────────────────────────────────────────────────────────────

create policy invoices_read on public.invoices
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist']) or owner_id = app.current_owner_id());

create policy invoices_write on public.invoices
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist']))
  with check (app.has_role(array['owner', 'admin', 'receptionist']));

create policy invoice_items_read on public.invoice_items
  for select to authenticated
  using (
    exists (
      select 1 from public.invoices i
       where i.id = invoice_items.invoice_id
         and (app.has_role(array['owner', 'admin', 'receptionist'])
              or i.owner_id = app.current_owner_id())
    )
  );

create policy invoice_items_write on public.invoice_items
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist']))
  with check (app.has_role(array['owner', 'admin', 'receptionist']));

create policy payments_read on public.payments
  for select to authenticated
  using (
    exists (
      select 1 from public.invoices i
       where i.id = payments.invoice_id
         and (app.has_role(array['owner', 'admin', 'receptionist'])
              or i.owner_id = app.current_owner_id())
    )
  );

create policy payments_write on public.payments
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist']))
  with check (app.has_role(array['owner', 'admin', 'receptionist']));

-- ── Operasional ─────────────────────────────────────────────────────────────

create policy vaccine_programs_read on public.vaccine_programs
  for select to authenticated
  using (true);

create policy vaccine_programs_write on public.vaccine_programs
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

create policy vaccinations_read on public.vaccinations
  for select to authenticated
  using (app.is_staff() or app.owns_pet(pet_id));

create policy vaccinations_write on public.vaccinations
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));

create policy kennels_read on public.kennels
  for select to authenticated
  using (app.is_staff());

create policy kennels_write on public.kennels
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

create policy boarding_stays_read on public.boarding_stays
  for select to authenticated
  using (app.is_staff() or app.owns_pet(pet_id));

create policy boarding_stays_write on public.boarding_stays
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic']));

create policy boarding_logs_read on public.boarding_logs
  for select to authenticated
  using (
    app.is_staff()
    or exists (
      select 1 from public.boarding_stays b
       where b.id = boarding_logs.stay_id and app.owns_pet(b.pet_id)
    )
  );

create policy boarding_logs_insert on public.boarding_logs
  for insert to authenticated
  with check (app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic']));

create policy grooming_read on public.grooming_bookings
  for select to authenticated
  using (app.is_staff() or app.owns_pet(pet_id));

create policy grooming_write on public.grooming_bookings
  for all to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist', 'paramedic']))
  with check (app.has_role(array['owner', 'admin', 'receptionist', 'paramedic']));

-- ── Otomasi & sistem ────────────────────────────────────────────────────────

create policy notification_templates_read on public.notification_templates
  for select to authenticated
  using (app.is_staff());

create policy notification_templates_write on public.notification_templates
  for all to authenticated
  using (app.has_role(array['owner', 'admin']))
  with check (app.has_role(array['owner', 'admin']));

create policy notification_outbox_read on public.notification_outbox
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist']));

create policy notification_outbox_insert on public.notification_outbox
  for insert to authenticated
  with check (app.is_staff());

-- Worker memakai service role (bypass RLS) untuk mengambil & memperbarui antrean.

create policy notification_logs_read on public.notification_logs
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist']));

create policy notification_logs_insert on public.notification_logs
  for insert to authenticated
  with check (app.is_staff());

create policy audit_logs_read on public.audit_logs
  for select to authenticated
  using (app.has_role(array['owner', 'admin']));

create policy audit_logs_insert on public.audit_logs
  for insert to authenticated
  with check (actor_id = auth.uid());
