-- 0010_grants.sql
-- Project Supabase baru tidak lagi memberi GRANT otomatis ke role Data API.
-- RLS tetap menjadi gerbang utama; GRANT hanya membuka akses ke skema/tabel.
-- Tanpa ini, login berhasil tetapi setiap query ditolak "permission denied".

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema app to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;

grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tabel dan sequence yang dibuat setelah migrasi ini mengikuti aturan yang sama.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;

-- Halaman booking publik hanya perlu daftar layanan yang aktif.
grant select on table public.services to anon;

drop policy if exists services_public_read on public.services;
create policy services_public_read on public.services
  for select to anon
  using (active);

-- Fungsi trigger tidak boleh dipanggil langsung lewat Data API.
-- Trigger tetap berjalan: eksekusi trigger tidak memeriksa hak EXECUTE pemanggil.
revoke execute on function app.prevent_mutation() from public, anon, authenticated;
revoke execute on function app.medical_record_guard() from public, anon, authenticated;
revoke execute on function app.mark_superseded() from public, anon, authenticated;
revoke execute on function app.check_stock_available() from public, anon, authenticated;
revoke execute on function app.check_dose_approver() from public, anon, authenticated;
revoke execute on function app.require_approved_doses() from public, anon, authenticated;
revoke execute on function app.set_vaccine_due() from public, anon, authenticated;
revoke execute on function app.sync_invoice_payment() from public, anon, authenticated;
revoke execute on function app.set_updated_at() from public, anon, authenticated;
revoke execute on function app.stock_direction(text) from public, anon, authenticated;
