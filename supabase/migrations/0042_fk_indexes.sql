-- 0042 — indeks penutup untuk seluruh foreign key yang belum terindeks.
--
-- Postgres tidak membuat indeks otomatis untuk kolom FK. Tanpa indeks,
-- DELETE/UPDATE pada tabel induk memindai tabel anak penuh, dan join/RLS
-- pada kolom itu tidak memakai index scan. Daftar ini = 35 temuan
-- `unindexed_foreign_keys` dari Supabase Performance Advisor (28 Nov 2026).
-- `create index` biasa (bukan concurrently) aman karena migrasi berjalan
-- dalam satu transaksi dan tabel masih kecil.

-- ── Rawat inap ──────────────────────────────────────────────────────────────
create index if not exists boarding_logs_recorded_by_idx on public.boarding_logs (recorded_by);
create index if not exists boarding_stays_created_by_idx on public.boarding_stays (created_by);

-- ── Booking ─────────────────────────────────────────────────────────────────
create index if not exists booking_requests_decided_by_idx on public.booking_requests (decided_by);
create index if not exists booking_requests_service_id_idx on public.booking_requests (service_id);
create index if not exists booking_requests_visit_id_idx on public.booking_requests (visit_id);

-- ── Farmasi ─────────────────────────────────────────────────────────────────
create index if not exists drug_batches_created_by_idx on public.drug_batches (created_by);
create index if not exists prescription_items_approved_by_idx on public.prescription_items (approved_by);
create index if not exists prescription_items_drug_id_idx on public.prescription_items (drug_id);
create index if not exists prescriptions_dispensed_by_idx on public.prescriptions (dispensed_by);
create index if not exists prescriptions_vet_id_idx on public.prescriptions (vet_id);
create index if not exists stock_movements_created_by_idx on public.stock_movements (created_by);

-- ── Grooming ────────────────────────────────────────────────────────────────
create index if not exists grooming_bookings_created_by_idx on public.grooming_bookings (created_by);
create index if not exists grooming_bookings_groomer_id_idx on public.grooming_bookings (groomer_id);
create index if not exists grooming_bookings_invoice_id_idx on public.grooming_bookings (invoice_id);
create index if not exists grooming_bookings_pet_id_idx on public.grooming_bookings (pet_id);
create index if not exists grooming_bookings_service_id_idx on public.grooming_bookings (service_id);

-- ── Kasir ───────────────────────────────────────────────────────────────────
create index if not exists invoices_created_by_idx on public.invoices (created_by);
create index if not exists invoices_pet_id_idx on public.invoices (pet_id);
create index if not exists payments_confirmed_by_idx on public.payments (confirmed_by);

-- ── Rekam medis ─────────────────────────────────────────────────────────────
create index if not exists medical_records_author_id_idx on public.medical_records (author_id);
create index if not exists medical_records_superseded_by_idx on public.medical_records (superseded_by);
create index if not exists medical_records_supersedes_id_idx on public.medical_records (supersedes_id);
create index if not exists treatments_performed_by_idx on public.treatments (performed_by);
create index if not exists vitals_recorded_by_idx on public.vitals (recorded_by);

-- ── Pasien ──────────────────────────────────────────────────────────────────
create index if not exists pet_allergies_recorded_by_idx on public.pet_allergies (recorded_by);
create index if not exists pet_conditions_recorded_by_idx on public.pet_conditions (recorded_by);
create index if not exists pet_weights_recorded_by_idx on public.pet_weights (recorded_by);

-- ── Jadwal ──────────────────────────────────────────────────────────────────
create index if not exists staff_time_off_staff_id_idx on public.staff_time_off (staff_id);

-- ── Vaksinasi ───────────────────────────────────────────────────────────────
create index if not exists vaccinations_administered_by_idx on public.vaccinations (administered_by);
create index if not exists vaccinations_batch_id_idx on public.vaccinations (batch_id);
create index if not exists vaccinations_program_id_idx on public.vaccinations (program_id);
create index if not exists vaccinations_visit_id_idx on public.vaccinations (visit_id);

-- ── Kunjungan ───────────────────────────────────────────────────────────────
create index if not exists visits_created_by_idx on public.visits (created_by);
create index if not exists visits_service_id_idx on public.visits (service_id);
-- FK komposit (pet_id, owner_id); visits_pet_idx hanya menutup pet_id.
create index if not exists visits_pet_owner_idx on public.visits (pet_id, owner_id);
