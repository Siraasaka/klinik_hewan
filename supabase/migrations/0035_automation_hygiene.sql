-- 0035 — otomasi harian: booking kedaluwarsa + penagihan tidak tiap hari

create or replace function public.enqueue_daily_notifications(p_run_date date default ((now() at time zone 'Asia/Jakarta'))::date)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_phone    text;
  v_count    integer := 0;
  v_rows     integer;
  v_row      record;
begin
  -- Booking yang jamnya sudah lewat dan tak pernah diputuskan tidak boleh
  -- mengunci slot selamanya lewat booking_requests_slot_unique.
  update public.booking_requests
     set status = 'cancelled',
         decision_note = 'Kedaluwarsa otomatis',
         decided_at = now()
   where status = 'pending'
     and scheduled_at < now();

  select phone into v_phone from public.clinic_settings where id = 1;

  for v_row in
    select v.id, o.phone, p.name pet_name, v.scheduled_at
    from public.visits v
    join public.owners o on o.id = v.owner_id
    join public.pets p on p.id = v.pet_id
    where v.scheduled_at >= ((p_run_date + 1)::timestamp at time zone 'Asia/Jakarta')
      and v.scheduled_at < ((p_run_date + 2)::timestamp at time zone 'Asia/Jakarta')
      and v.status in ('booked', 'confirmed')
  loop
    insert into public.notification_outbox(
      idempotency_key, to_phone, body, ref_type, ref_id
    ) values (
      'appointment-h1:' || v_row.id || ':' || p_run_date,
      v_row.phone,
      'Pengingat: ' || v_row.pet_name || ' memiliki janji besok.',
      'visit',
      v_row.id
    ) on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  for v_row in
    select v.id, o.phone, p.name pet_name, v.finished_at,
      (p_run_date - (v.finished_at at time zone 'Asia/Jakarta')::date) days_after
    from public.visits v
    join public.owners o on o.id = v.owner_id
    join public.pets p on p.id = v.pet_id
    where (v.finished_at at time zone 'Asia/Jakarta')::date in (p_run_date - 1, p_run_date - 3)
      and v.status in ('paid', 'completed')
  loop
    insert into public.notification_outbox(
      idempotency_key, to_phone, body, ref_type, ref_id
    ) values (
      'followup-h' || v_row.days_after || ':' || v_row.id,
      v_row.phone,
      'Bagaimana kondisi ' || v_row.pet_name || ' setelah kunjungan? Silakan hubungi klinik bila ada keluhan.',
      'visit',
      v_row.id
    ) on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  for v_row in
    select distinct on (vac.pet_id, vac.program_id)
      vac.id, o.phone, p.name pet_name, vp.name program_name, vac.next_due_on
    from public.vaccinations vac
    join public.pets p on p.id = vac.pet_id
    join public.owners o on o.id = p.owner_id
    join public.vaccine_programs vp on vp.id = vac.program_id
    where vac.next_due_on = p_run_date + 1
    order by vac.pet_id, vac.program_id, vac.administered_on desc
  loop
    insert into public.notification_outbox(
      idempotency_key, to_phone, body, ref_type, ref_id
    ) values (
      'booster-h1:' || v_row.id || ':' || p_run_date,
      v_row.phone,
      'Pengingat vaksin ' || v_row.program_name || ' untuk ' || v_row.pet_name || ' jatuh tempo besok.',
      'vaccination',
      v_row.id
    ) on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  if v_phone is not null then
    for v_row in
      select d.id, d.name, s.stock, d.min_stock
      from public.v_drug_stock s
      join public.drugs d on d.id = s.id
      where s.is_low
    loop
      insert into public.notification_outbox(
        idempotency_key, to_phone, body, ref_type, ref_id
      ) values (
        'stock-min:' || v_row.id || ':' || p_run_date,
        v_phone,
        'Stok minimum: ' || v_row.name || ' tersisa ' || v_row.stock || ', minimum ' || v_row.min_stock || '.',
        'drug',
        v_row.id
      ) on conflict do nothing;
      get diagnostics v_rows = row_count;
      v_count := v_count + v_rows;
    end loop;
  end if;

  -- Penagihan hanya di hari ke-1, 7, 14, dan 30. Sebelumnya setiap invoice
  -- belum lunas mengirim satu pesan SETIAP hari tanpa batas.
  for v_row in
    select i.id, o.phone, p.name pet_name, i.number, i.total - i.paid_amount remaining
    from public.invoices i
    join public.owners o on o.id = i.owner_id
    left join public.pets p on p.id = i.pet_id
    where i.status in ('issued', 'partial')
      and (p_run_date - (i.created_at at time zone 'Asia/Jakarta')::date) in (1, 7, 14, 30)
  loop
    insert into public.notification_outbox(
      idempotency_key, to_phone, body, ref_type, ref_id
    ) values (
      'receivable:' || v_row.id || ':' || p_run_date,
      v_row.phone,
      'Pengingat tagihan ' || v_row.number || ' untuk ' || coalesce(v_row.pet_name, 'hewan') || ': Rp' || v_row.remaining || '.',
      'invoice',
      v_row.id
    ) on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  return v_count;
end;
$$;
