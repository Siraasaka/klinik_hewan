-- 0058 — Kasir: tampilkan updated_at invoice di v_invoice_summary.
--
-- Halaman kasir butuh kolom "Terakhir diubah" untuk tabel tagihan. invoices
-- sudah punya updated_at + trigger invoices_set_updated_at sejak 0005, jadi
-- yang kurang hanya kolomnya di view ringkasan. Definisi view identik dengan
-- hasil sekarang (0019 + rename kolom 0054) hanya menambah i.updated_at di
-- posisi terakhir, syarat wajib CREATE OR REPLACE VIEW.
-- View saja → RLS (security_invoker) dan GRANT tidak berubah.

create or replace view public.v_invoice_summary
with (security_invoker = true)
as
select
  i.id,
  i.number,
  i.status,
  i.visit_id,
  i.client_id,
  i.pet_id,
  i.subtotal,
  i.discount,
  i.tax,
  i.total,
  i.paid_amount,
  i.notes,
  i.issued_at,
  i.created_at,
  o.full_name as client_name,
  o.phone     as client_phone,
  p.name      as pet_name,
  p.species,
  v.queue_number,
  v.queue_date,
  v.status    as visit_status,
  i.updated_at
from public.invoices i
join public.clients o on o.id = i.client_id
left join public.pets p on p.id = i.pet_id
left join public.visits v on v.id = i.visit_id;

comment on view public.v_invoice_summary is
  'Ringkasan invoice untuk kasir, termasuk updated_at untuk kolom terakhir diubah.
   security_invoker agar RLS tabel dasar tetap berlaku.';

grant select on public.v_invoice_summary to authenticated;
