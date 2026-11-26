-- 0019 — Kasir: invoice dari kunjungan, pembayaran, anti "paid tanpa pembayaran"
--
-- Aturan yang ditegakkan:
--   1. Satu kunjungan hanya boleh punya satu invoice aktif (void boleh dibuat ulang).
--   2. Invoice dibuat dari layanan kunjungan + tindakan + obat resep yang sudah
--      diserahkan. Harga disimpan sebagai snapshot (bigint rupiah).
--   3. `paid_amount` hanya boleh berubah lewat tabel `payments`.
--   4. Status invoice `paid` wajib punya pembayaran confirmed yang menutup total.
--   5. Kunjungan tidak bisa ditandai `paid` tanpa invoice yang lunas — menutup
--      celah "paid tanpa payments" yang tercatat di docs/ALUR-APLIKASI.md.
--   6. Pembayaran lunas pada kunjungan `awaiting_payment` otomatis memindahkan
--      kunjungan ke `paid` dalam transaksi yang sama.

-- ── Nomor invoice ───────────────────────────────────────────────────────────

create sequence if not exists public.invoice_number_seq;

create unique index if not exists invoices_visit_active_unique
  on public.invoices (visit_id)
  where visit_id is not null and status <> 'void';

-- ── Total invoice mengikuti item ────────────────────────────────────────────

create or replace function app.sync_invoice_items()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_subtotal   bigint;
begin
  select coalesce(sum(line_total), 0)
    into v_subtotal
    from public.invoice_items
   where invoice_id = v_invoice_id;

  update public.invoices
     set subtotal = v_subtotal,
         total    = v_subtotal - discount + tax
   where id = v_invoice_id;

  return null;
end;
$$;

create trigger invoice_items_sync_totals
  after insert or update or delete on public.invoice_items
  for each row execute function app.sync_invoice_items();

-- Item invoice tidak boleh diubah setelah ada pembayaran atau invoice ditutup.
create or replace function app.guard_invoice_items()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_status     text;
begin
  if tg_op = 'UPDATE' and old.invoice_id is distinct from new.invoice_id then
    raise exception 'Item invoice tidak boleh dipindah ke invoice lain'
      using errcode = 'restrict_violation';
  end if;

  select status into v_status from public.invoices where id = v_invoice_id;

  if v_status in ('paid', 'void')
     or exists (
       select 1 from public.payments p
        where p.invoice_id = v_invoice_id
          and p.status in ('pending', 'confirmed')
     ) then
    raise exception 'Item invoice tidak bisa diubah setelah ada pembayaran atau invoice ditutup'
      using errcode = 'restrict_violation';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger invoice_items_guard
  before insert or update or delete on public.invoice_items
  for each row execute function app.guard_invoice_items();

-- ── Invoice: paid_amount & status hanya boleh dari payments ─────────────────

create or replace function app.guard_invoice_paid()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_paid bigint;
begin
  select coalesce(sum(amount), 0)
    into v_paid
    from public.payments
   where invoice_id = new.id
     and status = 'confirmed';

  if new.paid_amount is distinct from v_paid then
    raise exception 'paid_amount invoice hanya boleh diubah lewat tabel payments'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' then
    if old.number is distinct from new.number
       or old.visit_id is distinct from new.visit_id
       or old.owner_id is distinct from new.owner_id
       or old.pet_id is distinct from new.pet_id then
      raise exception 'Identitas invoice tidak boleh diubah'
        using errcode = 'restrict_violation';
    end if;

    if old.status in ('paid', 'void')
       and (old.subtotal is distinct from new.subtotal
            or old.discount is distinct from new.discount
            or old.tax is distinct from new.tax
            or old.total is distinct from new.total) then
      raise exception 'Total invoice yang sudah lunas/void tidak boleh diubah'
        using errcode = 'restrict_violation';
    end if;

    if exists (
      select 1 from public.payments p
       where p.invoice_id = new.id and p.status = 'confirmed'
    ) and (old.subtotal is distinct from new.subtotal
           or old.discount is distinct from new.discount
           or old.tax is distinct from new.tax
           or old.total is distinct from new.total) then
      raise exception 'Total invoice tidak boleh diubah setelah ada pembayaran'
        using errcode = 'restrict_violation';
    end if;
  end if;

  if new.status = 'paid' and (new.total <= 0 or v_paid < new.total) then
    raise exception 'Invoice tidak bisa paid tanpa pembayaran yang menutup total'
      using errcode = 'check_violation';
  end if;

  if new.status = 'partial' and (v_paid <= 0 or v_paid >= new.total) then
    raise exception 'Status partial hanya sah bila pembayaran sebagian sudah tercatat'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger invoices_guard_paid
  before insert or update on public.invoices
  for each row execute function app.guard_invoice_paid();

-- ── Kunjungan paid wajib punya invoice lunas ────────────────────────────────

create or replace function app.guard_visit_paid()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    if not exists (
      select 1
        from public.invoices i
       where i.visit_id = new.id
         and i.status = 'paid'
         and i.total > 0
         and i.paid_amount >= i.total
    ) then
      raise exception 'Kunjungan tidak bisa ditandai paid tanpa invoice yang lunas'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger visits_guard_paid
  before update on public.visits
  for each row execute function app.guard_visit_paid();

-- ── Buat invoice dari kunjungan (satu transaksi) ────────────────────────────

create or replace function public.create_invoice_from_visit(p_visit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor      uuid := auth.uid();
  v_role       text;
  v_visit      record;
  v_invoice_id uuid;
  v_number     text;
  v_sort       integer := 0;
  v_price      bigint;
  v_item       record;
  v_subtotal   bigint := 0;
  v_items      integer := 0;
begin
  select s.role
    into v_role
    from public.staff s
   where s.id = v_actor
     and s.active;

  if v_role is null or v_role not in ('owner', 'admin', 'receptionist') then
    raise exception 'Hanya owner/admin/resepsionis aktif yang boleh membuat invoice'
      using errcode = 'insufficient_privilege';
  end if;

  select v.id, v.status, v.pet_id, v.owner_id, v.service_id
    into v_visit
    from public.visits v
   where v.id = p_visit_id
     for update;

  if not found then
    raise exception 'Kunjungan tidak ditemukan'
      using errcode = 'no_data_found';
  end if;

  if v_visit.status not in ('in_exam', 'treatment', 'awaiting_payment') then
    raise exception 'Invoice hanya bisa dibuat untuk kunjungan yang sedang ditangani atau menunggu pembayaran (status: %)', v_visit.status
      using errcode = 'check_violation';
  end if;

  if exists (
    select 1 from public.invoices i
     where i.visit_id = p_visit_id
       and i.status <> 'void'
  ) then
    raise exception 'Kunjungan ini sudah punya invoice aktif'
      using errcode = 'unique_violation';
  end if;

  v_number := 'INV-'
    || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD')
    || '-'
    || lpad(nextval('public.invoice_number_seq')::text, 4, '0');

  insert into public.invoices
    (number, visit_id, owner_id, pet_id, status, subtotal, discount, tax, total,
     paid_amount, issued_at, created_by)
  values
    (v_number, p_visit_id, v_visit.owner_id, v_visit.pet_id, 'issued',
     0, 0, 0, 0, 0, now(), v_actor)
  returning id into v_invoice_id;

  -- Layanan kunjungan memakai harga yang berlaku hari ini.
  if v_visit.service_id is not null then
    select sp.price
      into v_price
      from public.service_prices sp
     where sp.service_id = v_visit.service_id
       and sp.valid_from <= current_date
       and (sp.valid_to is null or sp.valid_to >= current_date)
     order by sp.valid_from desc
     limit 1;

    if v_price is null then
      raise exception 'Harga layanan kunjungan belum diatur'
        using errcode = 'check_violation';
    end if;

    insert into public.invoice_items
      (invoice_id, description, unit_price, quantity, ref_type, ref_id, sort_order)
    values
      (v_invoice_id,
       'Layanan: ' || (select s.name from public.services s where s.id = v_visit.service_id),
       v_price, 1, 'service', v_visit.service_id, v_sort);

    v_sort  := v_sort + 1;
    v_items := v_items + 1;
  end if;

  -- Tindakan belum punya kolom tarif; masuk sebagai item 0 dan bisa diberi
  -- harga oleh kasir sebelum pembayaran.
  for v_item in
    select t.id, t.name
      from public.treatments t
      join public.medical_records mr on mr.id = t.medical_record_id
     where mr.visit_id = p_visit_id
     order by t.performed_at, t.id
  loop
    insert into public.invoice_items
      (invoice_id, description, unit_price, quantity, ref_type, ref_id, sort_order)
    values
      (v_invoice_id, 'Tindakan: ' || v_item.name, 0, 1, 'treatment', v_item.id, v_sort);

    v_sort  := v_sort + 1;
    v_items := v_items + 1;
  end loop;

  -- Obat hanya dari resep yang sudah diserahkan. Harga snapshot = unit_cost
  -- batch terakhir; kasir dapat menyesuaikan sebelum pembayaran.
  for v_item in
    select pi.id, pi.drug_id, pi.drug_name_snapshot, pi.quantity
      from public.prescription_items pi
      join public.prescriptions p on p.id = pi.prescription_id
     where p.visit_id = p_visit_id
       and p.status = 'dispensed'
     order by p.created_at, pi.created_at, pi.id
  loop
    select b.unit_cost
      into v_price
      from public.drug_batches b
     where b.drug_id = v_item.drug_id
     order by b.received_at desc, b.created_at desc, b.id desc
     limit 1;

    insert into public.invoice_items
      (invoice_id, description, unit_price, quantity, ref_type, ref_id, sort_order)
    values
      (v_invoice_id, 'Obat: ' || v_item.drug_name_snapshot,
       coalesce(v_price, 0), v_item.quantity, 'prescription_item', v_item.id, v_sort);

    v_sort  := v_sort + 1;
    v_items := v_items + 1;
  end loop;

  if v_items = 0 then
    raise exception 'Tidak ada layanan, tindakan, atau obat untuk ditagih'
      using errcode = 'check_violation';
  end if;

  select coalesce(sum(line_total), 0)
    into v_subtotal
    from public.invoice_items
   where invoice_id = v_invoice_id;

  return jsonb_build_object(
    'invoice_id', v_invoice_id,
    'number', v_number,
    'item_count', v_items,
    'subtotal', v_subtotal,
    'total', v_subtotal
  );
end;
$$;

comment on function public.create_invoice_from_visit(uuid) is
  'Membuat invoice dari layanan, tindakan, dan obat resep dispensed untuk satu kunjungan.';

-- ── Catat pembayaran (satu transaksi dengan status kunjungan) ───────────────

create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount bigint,
  p_method text,
  p_notes text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor        uuid := auth.uid();
  v_role         text;
  v_inv          record;
  v_status       text;
  v_payment_id   uuid;
  v_key          text;
  v_remaining    bigint;
begin
  select s.role
    into v_role
    from public.staff s
   where s.id = v_actor
     and s.active;

  if v_role is null or v_role not in ('owner', 'admin', 'receptionist') then
    raise exception 'Hanya owner/admin/resepsionis aktif yang boleh mencatat pembayaran'
      using errcode = 'insufficient_privilege';
  end if;

  select i.id, i.status, i.total, i.paid_amount, i.visit_id
    into v_inv
    from public.invoices i
   where i.id = p_invoice_id
     for update;

  if not found then
    raise exception 'Invoice tidak ditemukan'
      using errcode = 'no_data_found';
  end if;

  if v_inv.status = 'void' then
    raise exception 'Invoice sudah dibatalkan'
      using errcode = 'check_violation';
  end if;

  if v_inv.status = 'paid' then
    raise exception 'Invoice sudah lunas'
      using errcode = 'check_violation';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal pembayaran harus lebih dari 0'
      using errcode = 'check_violation';
  end if;

  if p_method not in ('cash', 'transfer', 'qris', 'card') then
    raise exception 'Metode pembayaran tidak dikenal'
      using errcode = 'check_violation';
  end if;

  v_remaining := v_inv.total - v_inv.paid_amount;

  if p_amount > v_remaining then
    raise exception 'Nominal melebihi sisa tagihan (%)', v_remaining
      using errcode = 'check_violation';
  end if;

  v_key := coalesce(nullif(trim(p_idempotency_key), ''), 'pay-' || gen_random_uuid()::text);

  insert into public.payments
    (invoice_id, amount, method, provider, idempotency_key, status, paid_at,
     confirmed_by, notes)
  values
    (p_invoice_id, p_amount, p_method, 'manual', v_key, 'confirmed', now(),
     v_actor, nullif(trim(p_notes), ''))
  returning id into v_payment_id;

  select i.status, i.paid_amount
    into v_status, v_remaining
    from public.invoices i
   where i.id = p_invoice_id;

  if v_status = 'paid' and v_inv.visit_id is not null then
    update public.visits
       set status = 'paid'
     where id = v_inv.visit_id
       and status = 'awaiting_payment';
  end if;

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'invoice_id', p_invoice_id,
    'status', v_status,
    'paid_amount', v_remaining,
    'total', v_inv.total,
    'visit_marked_paid', v_status = 'paid'
  );
end;
$$;

comment on function public.record_invoice_payment(uuid, bigint, text, text, text) is
  'Mencatat pembayaran confirmed, menyinkronkan status invoice, dan memindahkan kunjungan awaiting_payment ke paid.';

-- ── Hak eksekusi ────────────────────────────────────────────────────────────

revoke execute on function public.create_invoice_from_visit(uuid) from public, anon;
revoke execute on function public.record_invoice_payment(uuid, bigint, text, text, text) from public, anon;
grant execute on function public.create_invoice_from_visit(uuid) to authenticated;
grant execute on function public.record_invoice_payment(uuid, bigint, text, text, text) to authenticated;

revoke execute on function app.sync_invoice_items() from public, anon, authenticated;
revoke execute on function app.guard_invoice_items() from public, anon, authenticated;
revoke execute on function app.guard_invoice_paid() from public, anon, authenticated;
revoke execute on function app.guard_visit_paid() from public, anon, authenticated;

grant usage, select on sequence public.invoice_number_seq to authenticated, service_role;

-- ── View ringkasan invoice ──────────────────────────────────────────────────

create or replace view public.v_invoice_summary
with (security_invoker = true)
as
select
  i.id,
  i.number,
  i.status,
  i.visit_id,
  i.owner_id,
  i.pet_id,
  i.subtotal,
  i.discount,
  i.tax,
  i.total,
  i.paid_amount,
  i.notes,
  i.issued_at,
  i.created_at,
  o.full_name as owner_name,
  o.phone     as owner_phone,
  p.name      as pet_name,
  p.species,
  v.queue_number,
  v.queue_date,
  v.status    as visit_status
from public.invoices i
join public.owners o on o.id = i.owner_id
left join public.pets p on p.id = i.pet_id
left join public.visits v on v.id = i.visit_id;

comment on view public.v_invoice_summary is
  'Ringkasan invoice untuk kasir. security_invoker agar RLS tabel dasar tetap berlaku.';

grant select on public.v_invoice_summary to authenticated;
