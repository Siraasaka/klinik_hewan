-- Hapus data uji E2E (klien/hewan "E2E ...", email e2e*@klinik.test, batch obat
-- "E2E-*") beserta turunannya. Jalankan di SQL Editor Supabase.
-- Tabel append-only (rekam medis, stok, pembayaran) dilindungi trigger, jadi
-- trigger dimatikan sementara (session_replication_role = replica). Mode ini
-- juga mematikan FK & ON DELETE CASCADE, maka anak dihapus lebih dulu, eksplisit.
-- audit_logs sengaja TIDAK dihapus (jejak riwayat).
begin;
set local session_replication_role = replica;

create temp table x_c on commit drop as
  select id from public.clients where full_name like 'E2E %' or email like 'e2e%@klinik.test';
create temp table x_p on commit drop as
  select id from public.pets where client_id in (select id from x_c) or name like 'E2E %';
create temp table x_v on commit drop as
  select id from public.visits where pet_id in (select id from x_p);
create temp table x_inv on commit drop as
  select id from public.invoices where visit_id in (select id from x_v) or pet_id in (select id from x_p) or client_id in (select id from x_c);
create temp table x_rx on commit drop as
  select id from public.prescriptions where visit_id in (select id from x_v) or pet_id in (select id from x_p);
create temp table x_rxi on commit drop as
  select id from public.prescription_items where prescription_id in (select id from x_rx);
create temp table x_mr on commit drop as
  select id from public.medical_records where visit_id in (select id from x_v) or pet_id in (select id from x_p);
create temp table x_b on commit drop as
  select id from public.drug_batches where batch_number like 'E2E%';

delete from public.stock_movements
 where batch_id in (select id from x_b)
    or ref_id::text in (select id::text from x_rx union all select id::text from x_rxi union all select id::text from x_v);
delete from public.payments where invoice_id in (select id from x_inv);
delete from public.invoice_items where invoice_id in (select id from x_inv);
delete from public.invoices where id in (select id from x_inv);
delete from public.prescription_items where id in (select id from x_rxi);
delete from public.prescriptions where id in (select id from x_rx);
delete from public.diagnoses where medical_record_id in (select id from x_mr);
delete from public.treatments where medical_record_id in (select id from x_mr);
delete from public.medical_records where id in (select id from x_mr);
delete from public.vitals where visit_id in (select id from x_v) or pet_id in (select id from x_p);
delete from public.booking_requests where visit_id in (select id from x_v) or pet_name like 'E2E %';
delete from public.visits where id in (select id from x_v);
delete from public.pet_weights where pet_id in (select id from x_p);
delete from public.pet_allergies where pet_id in (select id from x_p);
delete from public.pet_conditions where pet_id in (select id from x_p);
delete from public.pets where id in (select id from x_p);
delete from public.client_users where client_id in (select id from x_c);
delete from public.clients where id in (select id from x_c);
delete from public.drug_batches where id in (select id from x_b);

commit;
