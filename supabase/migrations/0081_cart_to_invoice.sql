-- 0081 — Keranjang menjadi item invoice
--
-- `create_invoice_from_visit` disalin dari definisi live (0054 sudah menulis
-- ulang nama kolom) + satu loop baru: semua baris `visit_cart_items` milik
-- kunjungan masuk sebagai item invoice, lalu keranjang dikosongkan. Semua dalam
-- satu transaksi, jadi kunjungan yang hanya punya item keranjang tetap bisa
-- ditagih.

create or replace function app.create_invoice_from_visit(p_visit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_visit record;
  v_invoice_id uuid;
  v_number text;
  v_sort integer := 0;
  v_price bigint;
  v_item record;
  v_subtotal bigint := 0;
  v_items integer := 0;
  v_days integer;
begin
  select s.role into v_role from public.staff s where s.id = v_actor and s.active;
  if v_role is null or v_role not in ('admin', 'receptionist') then
    raise exception 'Hanya admin/resepsionis aktif yang boleh membuat invoice' using errcode = 'insufficient_privilege';
  end if;

  select v.id, v.status, v.pet_id, v.client_id, v.service_id into v_visit
    from public.visits v where v.id = p_visit_id for update;
  if not found then raise exception 'Kunjungan tidak ditemukan' using errcode = 'no_data_found'; end if;
  if v_visit.status not in ('in_exam', 'treatment', 'awaiting_payment') then
    raise exception 'Invoice hanya bisa dibuat untuk kunjungan yang sedang ditangani atau menunggu pembayaran (status: %)', v_visit.status using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.invoices i where i.visit_id = p_visit_id and i.status <> 'void') then
    raise exception 'Kunjungan ini sudah punya invoice aktif' using errcode = 'unique_violation';
  end if;

  v_number := 'INV-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD') || '-' || lpad(nextval('public.invoice_number_seq')::text, 4, '0');
  insert into public.invoices (number, visit_id, client_id, pet_id, status, subtotal, discount, tax, total, paid_amount, issued_at, created_by)
  values (v_number, p_visit_id, v_visit.client_id, v_visit.pet_id, 'issued', 0, 0, 0, 0, 0, now(), v_actor)
  returning id into v_invoice_id;

  if v_visit.service_id is not null then
    select sp.price into v_price from public.service_prices sp
      where sp.service_id = v_visit.service_id and sp.valid_from <= current_date
        and (sp.valid_to is null or sp.valid_to >= current_date)
      order by sp.valid_from desc limit 1;
    if v_price is null then raise exception 'Harga layanan kunjungan belum diatur' using errcode = 'check_violation'; end if;
    insert into public.invoice_items (invoice_id, description, unit_price, quantity, ref_type, ref_id, sort_order)
    values (v_invoice_id, 'Layanan: ' || (select s.name from public.services s where s.id = v_visit.service_id), v_price, 1, 'service', v_visit.service_id, v_sort);
    v_sort := v_sort + 1; v_items := v_items + 1;
  end if;

  for v_item in select t.id, t.name from public.treatments t join public.medical_records mr on mr.id = t.medical_record_id
    where mr.visit_id = p_visit_id order by t.performed_at, t.id loop
    insert into public.invoice_items (invoice_id, description, unit_price, quantity, ref_type, ref_id, sort_order)
    values (v_invoice_id, 'Tindakan: ' || v_item.name, 0, 1, 'treatment', v_item.id, v_sort);
    v_sort := v_sort + 1; v_items := v_items + 1;
  end loop;

  for v_item in select pi.id, pi.drug_id, pi.drug_name_snapshot, pi.quantity
    from public.prescription_items pi join public.prescriptions p on p.id = pi.prescription_id
    where p.visit_id = p_visit_id and p.status = 'dispensed'
    order by p.created_at, pi.created_at, pi.id loop
    select b.unit_cost into v_price from public.drug_batches b where b.drug_id = v_item.drug_id order by b.received_at desc, b.id desc limit 1;
    insert into public.invoice_items (invoice_id, description, unit_price, quantity, ref_type, ref_id, sort_order)
    values (v_invoice_id, 'Obat: ' || v_item.drug_name_snapshot, coalesce(v_price, 0), v_item.quantity, 'prescription_item', v_item.id, v_sort);
    v_sort := v_sort + 1; v_items := v_items + 1;
  end loop;

  for v_item in select b.id, b.kind, b.daily_rate, b.admitted_at, b.discharged_at
    from public.boarding_stays b where b.visit_id = p_visit_id and b.status <> 'cancelled'
    order by b.admitted_at, b.id loop
    v_days := greatest(1, ceil(extract(epoch from (coalesce(v_item.discharged_at, now()) - v_item.admitted_at)) / 86400)::integer);
    insert into public.invoice_items (invoice_id, description, unit_price, quantity, ref_type, ref_id, sort_order)
    values (v_invoice_id, case when v_item.kind = 'inap' then 'Rawat inap' else 'Penitipan' end || ' (' || v_days || ' hari)', v_item.daily_rate, v_days, 'boarding_stay', v_item.id, v_sort);
    v_sort := v_sort + 1; v_items := v_items + 1;
  end loop;

  for v_item in select c.id, c.description, c.label, c.unit_price, c.quantity, c.ref_type, c.ref_id
    from public.visit_cart_items c
    where c.visit_id = p_visit_id
    order by c.sort_order, c.created_at, c.id loop
    insert into public.invoice_items (invoice_id, description, label, unit_price, quantity, ref_type, ref_id, sort_order)
    values (v_invoice_id, v_item.description, v_item.label, v_item.unit_price, v_item.quantity, v_item.ref_type, v_item.ref_id, v_sort);
    v_sort := v_sort + 1; v_items := v_items + 1;
  end loop;

  delete from public.visit_cart_items where visit_id = p_visit_id;

  if v_items = 0 then raise exception 'Tidak ada layanan, tindakan, obat, atau hunian untuk ditagih' using errcode = 'check_violation'; end if;
  select coalesce(sum(line_total), 0) into v_subtotal from public.invoice_items where invoice_id = v_invoice_id;
  return jsonb_build_object('invoice_id', v_invoice_id, 'number', v_number, 'item_count', v_items, 'subtotal', v_subtotal, 'total', v_subtotal);
end;
$$;

comment on function app.create_invoice_from_visit(uuid) is
  'Membuat invoice kunjungan dari layanan, tindakan, resep, hunian, dan isi keranjang pasien.';
