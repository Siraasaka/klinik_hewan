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
  v_cart record;
  v_cart_item_id uuid;
  v_available integer;
  v_need integer;
  v_take integer;
  v_batch record;
begin
  select s.role into v_role from public.staff s where s.id = v_actor and s.active;
  if v_role is null or v_role not in ('admin', 'receptionist', 'vet', 'paramedic') then
    raise exception 'Hanya staf aktif yang boleh membuat invoice' using errcode = 'insufficient_privilege';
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
    insert into public.invoice_items (invoice_id, description, label, unit_price, quantity, ref_type, ref_id, sort_order)
    values (v_invoice_id, case when v_item.kind = 'inap' then 'Rawat inap' else 'Penitipan' end || ' (' || v_days || ' hari)', null, v_item.daily_rate, v_days, 'boarding_stay', v_item.id, v_sort);
    v_sort := v_sort + 1; v_items := v_items + 1;
  end loop;

  for v_cart in select c.id, c.description, c.label, c.unit_price, c.quantity, c.ref_type, c.ref_id
    from public.visit_cart_items c
    where c.visit_id = p_visit_id
    order by c.sort_order, c.created_at, c.id loop
    insert into public.invoice_items (invoice_id, description, label, unit_price, quantity, ref_type, ref_id, sort_order)
    values (v_invoice_id, v_cart.description, v_cart.label, v_cart.unit_price, v_cart.quantity, v_cart.ref_type, v_cart.ref_id, v_sort)
    returning id into v_cart_item_id;
    v_sort := v_sort + 1; v_items := v_items + 1;

    if v_cart.ref_type = 'drug' and v_cart.ref_id is not null then
      select coalesce(sum(r.remaining), 0)::integer into v_available
        from public.v_batch_remaining r
       where r.drug_id = v_cart.ref_id and r.expiry_date >= current_date;
      if v_available < v_cart.quantity then
        raise exception 'Stok obat keranjang tidak cukup: tersedia % item', v_available using errcode = 'check_violation';
      end if;
      v_need := v_cart.quantity;
      for v_batch in
        select b.id,
               coalesce((select sum(m.quantity * app.stock_direction(m.type, m.adjustment_sign))
                           from public.stock_movements m where m.batch_id = b.id), 0)::integer as remaining
          from public.drug_batches b
         where b.drug_id = v_cart.ref_id and b.expiry_date >= current_date
         order by b.expiry_date, b.received_at, b.id
           for update of b
      loop
        exit when v_need <= 0;
        if v_batch.remaining <= 0 then continue; end if;
        v_take := least(v_need, v_batch.remaining);
        insert into public.stock_movements (drug_id, batch_id, type, quantity, reason, ref_type, ref_id, created_by)
        values (v_cart.ref_id, v_batch.id, 'out', v_take,
                'Jual obat keranjang invoice ' || v_number, 'invoice_item', v_cart_item_id, v_actor);
        v_need := v_need - v_take;
      end loop;
      if v_need > 0 then
        raise exception 'Stok obat keranjang tidak cukup: kurang % item', v_need using errcode = 'check_violation';
      end if;
    end if;
  end loop;

  delete from public.visit_cart_items where visit_id = p_visit_id;

  if v_items = 0 then raise exception 'Tidak ada layanan, tindakan, obat, atau hunian untuk ditagih' using errcode = 'check_violation'; end if;
  select coalesce(sum(line_total), 0) into v_subtotal from public.invoice_items where invoice_id = v_invoice_id;
  return jsonb_build_object('invoice_id', v_invoice_id, 'number', v_number, 'item_count', v_items, 'subtotal', v_subtotal, 'total', v_subtotal);
end;
$$;

comment on function app.create_invoice_from_visit(uuid) is
  'Membuat invoice kunjungan dari layanan, tindakan, resep, hunian, dan isi keranjang pasien; obat keranjang memotong stok FEFO.';

grant select, insert, update, delete on public.visit_cart_items to authenticated;
grant select, insert, update, delete, truncate on public.visit_cart_items to service_role;
revoke truncate on public.visit_cart_items from anon, authenticated;
