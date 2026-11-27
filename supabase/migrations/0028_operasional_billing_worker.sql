-- 0028 — tarif rawat inap, RPC internal, outbox worker, otomasi harian

-- Hunian yang ditautkan ke kunjungan menjadi sumber item invoice.
create index if not exists boarding_stays_visit_idx
  on public.boarding_stays (visit_id)
  where visit_id is not null;

-- Fungsi SECURITY DEFINER tetap diperlukan untuk transaksi yang melewati RLS,
-- tetapi implementation dipindah ke schema internal. Nama public hanya wrapper
-- invoker sehingga tidak menjadi endpoint SECURITY DEFINER bagi authenticated.
alter function public.adjust_stock(uuid, integer, smallint, text) rename to _adjust_stock;
alter function public._adjust_stock(uuid, integer, smallint, text) set schema app;
alter function public.receive_drug_batch(uuid, text, date, integer, bigint, text) rename to _receive_drug_batch;
alter function public._receive_drug_batch(uuid, text, date, integer, bigint, text) set schema app;
alter function public.dispense_prescription(uuid) rename to _dispense_prescription;
alter function public._dispense_prescription(uuid) set schema app;
alter function public.record_invoice_payment(uuid, bigint, text, text, text) rename to _record_invoice_payment;
alter function public._record_invoice_payment(uuid, bigint, text, text, text) set schema app;
alter function public.create_invoice_from_visit(uuid) rename to _create_invoice_from_visit_legacy;
alter function public._create_invoice_from_visit_legacy(uuid) set schema app;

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
  if v_role is null or v_role not in ('owner', 'admin', 'receptionist') then
    raise exception 'Hanya owner/admin/resepsionis aktif yang boleh membuat invoice' using errcode = 'insufficient_privilege';
  end if;

  select v.id, v.status, v.pet_id, v.owner_id, v.service_id into v_visit
    from public.visits v where v.id = p_visit_id for update;
  if not found then raise exception 'Kunjungan tidak ditemukan' using errcode = 'no_data_found'; end if;
  if v_visit.status not in ('in_exam', 'treatment', 'awaiting_payment') then
    raise exception 'Invoice hanya bisa dibuat untuk kunjungan yang sedang ditangani atau menunggu pembayaran (status: %)', v_visit.status using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.invoices i where i.visit_id = p_visit_id and i.status <> 'void') then
    raise exception 'Kunjungan ini sudah punya invoice aktif' using errcode = 'unique_violation';
  end if;

  v_number := 'INV-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD') || '-' || lpad(nextval('public.invoice_number_seq')::text, 4, '0');
  insert into public.invoices (number, visit_id, owner_id, pet_id, status, subtotal, discount, tax, total, paid_amount, issued_at, created_by)
  values (v_number, p_visit_id, v_visit.owner_id, v_visit.pet_id, 'issued', 0, 0, 0, 0, 0, now(), v_actor)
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

  if v_items = 0 then raise exception 'Tidak ada layanan, tindakan, obat, atau hunian untuk ditagih' using errcode = 'check_violation'; end if;
  select coalesce(sum(line_total), 0) into v_subtotal from public.invoice_items where invoice_id = v_invoice_id;
  return jsonb_build_object('invoice_id', v_invoice_id, 'number', v_number, 'item_count', v_items, 'subtotal', v_subtotal, 'total', v_subtotal);
end;
$$;

create or replace function public.adjust_stock(p_batch_id uuid, p_quantity integer, p_direction smallint, p_reason text)
returns jsonb language sql security invoker set search_path = public, app, pg_temp
as $$ select app._adjust_stock($1, $2, $3, $4) $$;
create or replace function public.receive_drug_batch(p_drug_id uuid, p_batch_number text, p_expiry_date date, p_quantity integer, p_unit_cost bigint, p_supplier text default null)
returns jsonb language sql security invoker set search_path = public, app, pg_temp
as $$ select app._receive_drug_batch($1, $2, $3, $4, $5, $6) $$;
create or replace function public.dispense_prescription(p_prescription_id uuid)
returns jsonb language sql security invoker set search_path = public, app, pg_temp
as $$ select app._dispense_prescription($1) $$;
create or replace function public.record_invoice_payment(p_invoice_id uuid, p_amount bigint, p_method text, p_notes text default null, p_idempotency_key text default null)
returns jsonb language sql security invoker set search_path = public, app, pg_temp
as $$ select app._record_invoice_payment($1, $2, $3, $4, $5) $$;
create or replace function public.create_invoice_from_visit(p_visit_id uuid)
returns jsonb language sql security invoker set search_path = public, app, pg_temp
as $$ select app.create_invoice_from_visit($1) $$;

revoke execute on function public.adjust_stock(uuid, integer, smallint, text), public.receive_drug_batch(uuid, text, date, integer, bigint, text), public.dispense_prescription(uuid), public.record_invoice_payment(uuid, bigint, text, text, text), public.create_invoice_from_visit(uuid) from public, anon;
grant execute on function public.adjust_stock(uuid, integer, smallint, text), public.receive_drug_batch(uuid, text, date, integer, bigint, text), public.dispense_prescription(uuid), public.record_invoice_payment(uuid, bigint, text, text, text), public.create_invoice_from_visit(uuid) to authenticated;
grant execute on function app._adjust_stock(uuid, integer, smallint, text), app._receive_drug_batch(uuid, text, date, integer, bigint, text), app._dispense_prescription(uuid), app._record_invoice_payment(uuid, bigint, text, text, text), app.create_invoice_from_visit(uuid) to authenticated, service_role;
revoke execute on function app._create_invoice_from_visit_legacy(uuid) from public, anon, authenticated;

-- Worker-only claim/ack API. RLS tidak dipakai oleh service_role worker.
create or replace function public.claim_notification_outbox(p_worker text, p_limit integer default 20)
returns setof public.notification_outbox language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  return query
  with picked as (
    select o.id from public.notification_outbox o
    where (o.status in ('pending', 'failed') and o.scheduled_at <= now())
       or (o.status = 'processing' and o.locked_at < now() - interval '15 minutes')
    order by o.scheduled_at, o.created_at for update skip locked limit least(greatest(p_limit, 1), 100)
  )
  update public.notification_outbox o set status = 'processing', locked_at = now(), locked_by = p_worker
  from picked where o.id = picked.id returning o.*;
end;
$$;

create or replace function public.complete_notification_outbox(p_id uuid, p_provider text, p_provider_message_id text)
returns boolean language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  update public.notification_outbox set status = 'sent', sent_at = now(), locked_at = null, locked_by = null where id = p_id and status = 'processing';
  if not found then return false; end if;
  insert into public.notification_logs(outbox_id, provider, provider_message_id, status) values (p_id, p_provider, p_provider_message_id, 'sent');
  return true;
end;
$$;

create or replace function public.fail_notification_outbox(p_id uuid, p_error text, p_retry_at timestamptz, p_dead boolean)
returns boolean language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_status text := case when p_dead then 'dead' else 'failed' end;
begin
  update public.notification_outbox set status = v_status, attempts = attempts + 1, scheduled_at = coalesce(p_retry_at, scheduled_at), last_error = left(p_error, 1000), locked_at = null, locked_by = null where id = p_id and status = 'processing';
  if not found then return false; end if;
  insert into public.notification_logs(outbox_id, provider, status, error) values (p_id, 'openwa', 'failed', left(p_error, 1000));
  return true;
end;
$$;

revoke execute on function public.claim_notification_outbox(text, integer), public.complete_notification_outbox(uuid, text, text), public.fail_notification_outbox(uuid, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.claim_notification_outbox(text, integer), public.complete_notification_outbox(uuid, text, text), public.fail_notification_outbox(uuid, text, timestamptz, boolean) to service_role;

-- Satu panggilan cron per tanggal. Idempotensi dijaga idempotency_key unik.
create or replace function public.enqueue_daily_notifications(p_run_date date default (now() at time zone 'Asia/Jakarta')::date)
returns integer language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_phone text; v_count integer := 0; v_row record;
begin
  select phone into v_phone from public.clinic_settings where id = 1;
  for v_row in
    select v.id, o.phone, p.name pet_name, v.scheduled_at from public.visits v join public.owners o on o.id = v.owner_id join public.pets p on p.id = v.pet_id
    where v.scheduled_at >= ((p_run_date + 1)::timestamp at time zone 'Asia/Jakarta') and v.scheduled_at < ((p_run_date + 2)::timestamp at time zone 'Asia/Jakarta') and v.status in ('booked','confirmed')
  loop
    insert into public.notification_outbox(idempotency_key, to_phone, body, ref_type, ref_id) values ('appointment-h1:' || v_row.id || ':' || p_run_date, v_row.phone, 'Pengingat: ' || v_row.pet_name || ' memiliki janji besok.', 'visit', v_row.id) on conflict do nothing; get diagnostics v_count = row_count;
  end loop;
  for v_row in
    select v.id, o.phone, p.name pet_name, v.finished_at, (p_run_date - (v.finished_at at time zone 'Asia/Jakarta')::date) days_after from public.visits v join public.owners o on o.id = v.owner_id join public.pets p on p.id = v.pet_id
    where (v.finished_at at time zone 'Asia/Jakarta')::date in (p_run_date - 1, p_run_date - 3) and v.status in ('paid','completed')
  loop
    insert into public.notification_outbox(idempotency_key, to_phone, body, ref_type, ref_id) values ('followup-h' || v_row.days_after || ':' || v_row.id, v_row.phone, 'Bagaimana kondisi ' || v_row.pet_name || ' setelah kunjungan? Silakan hubungi klinik bila ada keluhan.', 'visit', v_row.id) on conflict do nothing;
  end loop;
  for v_row in select distinct on (vac.pet_id, vac.program_id) vac.id, o.phone, p.name pet_name, vp.name program_name, vac.next_due_on from public.vaccinations vac join public.pets p on p.id = vac.pet_id join public.owners o on o.id = p.owner_id join public.vaccine_programs vp on vp.id = vac.program_id where vac.next_due_on = p_run_date + 1 order by vac.pet_id, vac.program_id, vac.administered_on desc
  loop
    insert into public.notification_outbox(idempotency_key, to_phone, body, ref_type, ref_id) values ('booster-h1:' || v_row.id || ':' || p_run_date, v_row.phone, 'Pengingat vaksin ' || v_row.program_name || ' untuk ' || v_row.pet_name || ' jatuh tempo besok.', 'vaccination', v_row.id) on conflict do nothing;
  end loop;
  if v_phone is not null then
    for v_row in select d.id, d.name, s.stock, d.min_stock from public.v_drug_stock s join public.drugs d on d.id = s.id where s.is_low
    loop
      insert into public.notification_outbox(idempotency_key, to_phone, body, ref_type, ref_id) values ('stock-min:' || v_row.id || ':' || p_run_date, v_phone, 'Stok minimum: ' || v_row.name || ' tersisa ' || v_row.stock || ', minimum ' || v_row.min_stock || '.', 'drug', v_row.id) on conflict do nothing;
    end loop;
  end if;
  for v_row in select i.id, o.phone, p.name pet_name, i.number, i.total - i.paid_amount remaining from public.invoices i join public.owners o on o.id = i.owner_id left join public.pets p on p.id = i.pet_id where i.status in ('issued','partial') and i.created_at::date < p_run_date
  loop
    insert into public.notification_outbox(idempotency_key, to_phone, body, ref_type, ref_id) values ('receivable:' || v_row.id || ':' || p_run_date, v_row.phone, 'Pengingat tagihan ' || v_row.number || ' untuk ' || coalesce(v_row.pet_name, 'hewan') || ': Rp' || v_row.remaining || '.', 'invoice', v_row.id) on conflict do nothing;
  end loop;
  select count(*) into v_count from public.notification_outbox where created_at::date = p_run_date;
  return v_count;
end;
$$;
revoke execute on function public.enqueue_daily_notifications(date) from public, anon, authenticated;
grant execute on function public.enqueue_daily_notifications(date) to service_role;
