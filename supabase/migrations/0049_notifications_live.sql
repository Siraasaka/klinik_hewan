-- 0049 — Pengingat WhatsApp benar-benar jalan:
--   1. Isi pesan memakai notification_templates (bisa diedit di Pengaturan),
--      teks lama jadi cadangan bila template dimatikan/hilang.
--   2. Staf bisa mengantrekan ulang pesan gagal & menjalankan pengingat hari ini.
--   3. pg_cron mengisi antrean tiap hari 08.00 WIB.

insert into public.notification_templates (key, title, body, description)
values (
  'visit_followup',
  'Tindak lanjut setelah periksa',
  'Halo {{owner_name}}, bagaimana kabar {{pet_name}} {{days}} hari setelah periksa? Hubungi klinik bila ada keluhan.',
  'Dikirim H+1 dan H+3 setelah kunjungan selesai.'
)
on conflict (key) do nothing;

-- "Senin, 1 Des 2026"
create or replace function app.tanggal_id(p_date date)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from p_date)::int + 1]
    || ', ' || extract(day from p_date)::int
    || ' ' || (array['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'])[extract(month from p_date)::int]
    || ' ' || extract(year from p_date)::int;
$$;

-- 225000 → "Rp 225.000"
create or replace function app.rupiah(p_amount bigint)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select 'Rp ' || replace(to_char(p_amount, 'FM999G999G999G999'), ',', '.');
$$;

-- Isi {{key}} dari template aktif; NULL bila template tidak aktif/tidak ada.
create or replace function app.render_template(p_key text, p_vars jsonb)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_body text;
  v_key  text;
begin
  select body into v_body from public.notification_templates where key = p_key and active;
  if v_body is null then return null; end if;
  for v_key in select jsonb_object_keys(p_vars) loop
    v_body := replace(v_body, '{{' || v_key || '}}', coalesce(p_vars ->> v_key, ''));
  end loop;
  return v_body;
end;
$$;

revoke execute on function app.render_template(text, jsonb) from public, anon, authenticated;

create or replace function public.enqueue_daily_notifications(p_run_date date default ((now() at time zone 'Asia/Jakarta'))::date)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_phone text;
  v_count integer := 0;
  v_rows  integer;
  v_row   record;
  v_vars  jsonb;
begin
  -- Booking yang jamnya lewat tanpa keputusan tidak boleh mengunci slot.
  update public.booking_requests
     set status = 'cancelled', decision_note = 'Kedaluwarsa otomatis', decided_at = now()
   where status = 'pending' and scheduled_at < now();

  select phone into v_phone from public.clinic_settings where id = 1;

  -- H-1 janji
  for v_row in
    select v.id, o.phone, o.full_name, p.name pet_name, v.scheduled_at
    from public.visits v
    join public.owners o on o.id = v.owner_id
    join public.pets p on p.id = v.pet_id
    where v.scheduled_at >= ((p_run_date + 1)::timestamp at time zone 'Asia/Jakarta')
      and v.scheduled_at < ((p_run_date + 2)::timestamp at time zone 'Asia/Jakarta')
      and v.status in ('booked', 'confirmed')
  loop
    v_vars := jsonb_build_object(
      'owner_name', v_row.full_name, 'pet_name', v_row.pet_name,
      'date', app.tanggal_id((v_row.scheduled_at at time zone 'Asia/Jakarta')::date),
      'time', to_char(v_row.scheduled_at at time zone 'Asia/Jakarta', 'HH24.MI'));
    insert into public.notification_outbox (idempotency_key, to_phone, template_key, body, payload, ref_type, ref_id)
    values (
      'appointment-h1:' || v_row.id || ':' || p_run_date, v_row.phone, 'visit_reminder_h1',
      coalesce(app.render_template('visit_reminder_h1', v_vars),
               'Pengingat: ' || v_row.pet_name || ' memiliki janji besok pukul ' || (v_vars ->> 'time') || '.'),
      v_vars, 'visit', v_row.id)
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  -- H+1 / H+3 setelah kunjungan
  for v_row in
    select v.id, o.phone, o.full_name, p.name pet_name,
      (p_run_date - (v.finished_at at time zone 'Asia/Jakarta')::date) days_after
    from public.visits v
    join public.owners o on o.id = v.owner_id
    join public.pets p on p.id = v.pet_id
    where (v.finished_at at time zone 'Asia/Jakarta')::date in (p_run_date - 1, p_run_date - 3)
      and v.status in ('paid', 'completed')
  loop
    v_vars := jsonb_build_object('owner_name', v_row.full_name, 'pet_name', v_row.pet_name, 'days', v_row.days_after::text);
    insert into public.notification_outbox (idempotency_key, to_phone, template_key, body, payload, ref_type, ref_id)
    values (
      'followup-h' || v_row.days_after || ':' || v_row.id, v_row.phone, 'visit_followup',
      coalesce(app.render_template('visit_followup', v_vars),
               'Bagaimana kondisi ' || v_row.pet_name || ' setelah kunjungan? Silakan hubungi klinik bila ada keluhan.'),
      v_vars, 'visit', v_row.id)
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  -- Booster vaksin H-1
  for v_row in
    select distinct on (vac.pet_id, vac.program_id)
      vac.id, o.phone, o.full_name, p.name pet_name, vp.name program_name, vac.next_due_on
    from public.vaccinations vac
    join public.pets p on p.id = vac.pet_id
    join public.owners o on o.id = p.owner_id
    join public.vaccine_programs vp on vp.id = vac.program_id
    where vac.next_due_on = p_run_date + 1
    order by vac.pet_id, vac.program_id, vac.administered_on desc
  loop
    v_vars := jsonb_build_object(
      'owner_name', v_row.full_name, 'pet_name', v_row.pet_name,
      'vaccine_name', v_row.program_name, 'due_date', app.tanggal_id(v_row.next_due_on));
    insert into public.notification_outbox (idempotency_key, to_phone, template_key, body, payload, ref_type, ref_id)
    values (
      'booster-h1:' || v_row.id || ':' || p_run_date, v_row.phone, 'vaccine_due',
      coalesce(app.render_template('vaccine_due', v_vars),
               'Pengingat vaksin ' || v_row.program_name || ' untuk ' || v_row.pet_name || ' jatuh tempo besok.'),
      v_vars, 'vaccination', v_row.id)
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  -- Stok minimum ke nomor klinik (pesan internal, tanpa template)
  if v_phone is not null then
    for v_row in
      select d.id, d.name, s.stock, d.min_stock
      from public.v_drug_stock s
      join public.drugs d on d.id = s.id
      where s.is_low
    loop
      insert into public.notification_outbox (idempotency_key, to_phone, body, ref_type, ref_id)
      values (
        'stock-min:' || v_row.id || ':' || p_run_date, v_phone,
        'Stok minimum: ' || v_row.name || ' tersisa ' || v_row.stock || ', minimum ' || v_row.min_stock || '.',
        'drug', v_row.id)
      on conflict do nothing;
      get diagnostics v_rows = row_count;
      v_count := v_count + v_rows;
    end loop;
  end if;

  -- Penagihan hanya hari ke-1, 7, 14, 30 (0035)
  for v_row in
    select i.id, o.phone, o.full_name, p.name pet_name, i.number, i.total - i.paid_amount remaining
    from public.invoices i
    join public.owners o on o.id = i.owner_id
    left join public.pets p on p.id = i.pet_id
    where i.status in ('issued', 'partial')
      and (p_run_date - (i.created_at at time zone 'Asia/Jakarta')::date) in (1, 7, 14, 30)
  loop
    v_vars := jsonb_build_object(
      'owner_name', v_row.full_name, 'pet_name', coalesce(v_row.pet_name, 'hewan'),
      'invoice_number', v_row.number, 'amount', app.rupiah(v_row.remaining));
    insert into public.notification_outbox (idempotency_key, to_phone, template_key, body, payload, ref_type, ref_id)
    values (
      'receivable:' || v_row.id || ':' || p_run_date, v_row.phone, 'invoice_due',
      coalesce(app.render_template('invoice_due', v_vars),
               'Pengingat tagihan ' || v_row.number || ': ' || (v_vars ->> 'amount') || '.'),
      v_vars, 'invoice', v_row.id)
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  return v_count;
end;
$$;

revoke execute on function public.enqueue_daily_notifications(date) from public, anon, authenticated;
grant execute on function public.enqueue_daily_notifications(date) to service_role;

-- Tombol "Jalankan sekarang" (owner/admin). Idempoten: kunci per hari.
create or replace function public.run_daily_notifications_now()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.has_role(array['owner', 'admin']) then
    raise exception 'Hanya owner/admin' using errcode = 'insufficient_privilege';
  end if;
  return public.enqueue_daily_notifications();
end;
$$;

revoke execute on function public.run_daily_notifications_now() from public, anon;
grant execute on function public.run_daily_notifications_now() to authenticated;

-- Tombol "Kirim ulang" (owner/admin/resepsionis). Outbox sengaja tanpa policy
-- UPDATE (0007); perubahan status tetap lewat fungsi terkontrol ini.
create or replace function public.requeue_notification(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.has_role(array['owner', 'admin', 'receptionist']) then
    raise exception 'Peran tidak diizinkan' using errcode = 'insufficient_privilege';
  end if;
  update public.notification_outbox
     set status = 'pending', attempts = 0, scheduled_at = now(),
         locked_at = null, locked_by = null, last_error = null, updated_at = now()
   where id = p_id and status in ('failed', 'dead');
  if not found then
    raise exception 'Pesan tidak bisa dikirim ulang' using errcode = 'check_violation';
  end if;
end;
$$;

revoke execute on function public.requeue_notification(uuid) from public, anon;
grant execute on function public.requeue_notification(uuid) to authenticated;

-- Jadwal harian 08.00 WIB (01.00 UTC).
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'enqueue-daily-notifications';
select cron.schedule('enqueue-daily-notifications', '0 1 * * *', $$select public.enqueue_daily_notifications()$$);
