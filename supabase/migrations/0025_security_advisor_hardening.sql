-- 0025 — hardening advisor yang tidak mengubah kontrak aplikasi.
-- Webhook hanya worker/service_role; klien tidak boleh membaca atau menulisnya.
revoke all on table public.webhook_events from anon, authenticated;
create policy webhook_events_service_role_only
  on public.webhook_events
  for all
  to service_role
  using (true)
  with check (true);

-- Semua fungsi lama yang dipanggil trigger/RPC memakai path eksplisit agar
-- nama objek tidak dapat dibayangi schema dari role pemanggil.
alter function app.set_updated_at() set search_path = public, pg_temp;
alter function app.prevent_mutation() set search_path = public, pg_temp;
alter function app.medical_record_guard() set search_path = public, pg_temp;
alter function app.mark_superseded() set search_path = public, pg_temp;
alter function app.stock_direction(text) set search_path = public, pg_temp;
alter function app.stock_direction(text, smallint) set search_path = public, pg_temp;
alter function app.set_vaccine_due() set search_path = public, pg_temp;
alter function app.diagnoses_append_only() set search_path = public, pg_temp;
alter function app.treatments_append_only() set search_path = public, pg_temp;
