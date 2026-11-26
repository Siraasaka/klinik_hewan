-- 0020 — Inventori: konsentrasi obat, penyesuaian stok, penerimaan batch
--
-- Aturan yang ditegakkan:
--   1. Stok tetap hanya berubah lewat `stock_movements` (append-only).
--   2. Penerimaan stok membuat batch + pergerakan 'in' dalam SATU transaksi.
--   3. Penyesuaian stok memakai tipe 'adjustment' + arah (+1/−1) + alasan wajib.
--   4. Penyesuaian negatif tidak boleh membuat stok batch < 0.
--   5. Hanya owner/admin/dokter/paramedis aktif yang boleh menulis stok.
--   6. `drugs.concentration_mg_per_ml` dipakai kalkulator dosis; kolom ini
--      sebelumnya hanya ada di kode, belum di skema — halaman rekam medis
--      gagal memuat daftar obat tanpanya.

-- ── Konsentrasi obat ────────────────────────────────────────────────────────

alter table public.drugs
  add column if not exists concentration_mg_per_ml numeric(10, 3);

alter table public.drugs
  drop constraint if exists drugs_concentration_mg_per_ml_check;

alter table public.drugs
  add constraint drugs_concentration_mg_per_ml_check
  check (concentration_mg_per_ml is null or concentration_mg_per_ml > 0);

-- ── Arah penyesuaian ────────────────────────────────────────────────────────

alter table public.stock_movements
  add column if not exists adjustment_sign smallint;

alter table public.stock_movements
  drop constraint if exists stock_movements_type_check;

alter table public.stock_movements
  add constraint stock_movements_type_check
  check (type in ('in', 'out', 'return', 'expired', 'disposal', 'adjustment'));

alter table public.stock_movements
  drop constraint if exists stock_movements_adjustment_sign_check;

alter table public.stock_movements
  add constraint stock_movements_adjustment_sign_check
  check (
    (type = 'adjustment' and adjustment_sign in (-1, 1))
    or (type <> 'adjustment' and adjustment_sign is null)
  );

-- ── Arah pergerakan dengan tanda penyesuaian ────────────────────────────────
-- Overload dua argumen; versi satu argumen tetap ada agar kompatibel.

create or replace function app.stock_direction(p_type text, p_adjustment_sign smallint)
returns integer
language sql
immutable
as $$
  select case
    when p_type in ('in', 'return') then 1
    when p_type = 'adjustment' then coalesce(p_adjustment_sign, 1)
    else -1
  end;
$$;

revoke execute on function app.stock_direction(text, smallint)
  from public, anon, authenticated;

-- ── View stok: hitung penyesuaian ───────────────────────────────────────────
-- Arah dihitung inline supaya view security_invoker tidak bergantung pada
-- hak EXECUTE fungsi helper.

create or replace view public.v_batch_remaining
with (security_invoker = true)
as
select
  b.id             as batch_id,
  b.drug_id,
  b.batch_number,
  b.expiry_date,
  b.quantity_received,
  coalesce(sum(
    case
      when m.type in ('in', 'return') then m.quantity
      when m.type = 'adjustment' then m.quantity * coalesce(m.adjustment_sign, 1)
      else -m.quantity
    end
  ), 0)::integer as remaining
from public.drug_batches b
left join public.stock_movements m on m.batch_id = b.id
group by b.id, b.drug_id, b.batch_number, b.expiry_date, b.quantity_received;

-- ── Trigger stok: penyesuaian boleh menambah atau mengurangi ────────────────

create or replace function app.check_stock_available()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_remaining integer;
  v_delta     integer;
begin
  perform 1 from public.drug_batches where id = new.batch_id for update;

  select coalesce(sum(m.quantity * app.stock_direction(m.type, m.adjustment_sign)), 0)
    into v_remaining
    from public.stock_movements m
   where m.batch_id = new.batch_id;

  v_delta := new.quantity * app.stock_direction(new.type, new.adjustment_sign);

  if v_remaining + v_delta < 0 then
    raise exception 'Stok batch tidak cukup: tersedia %, diminta %', v_remaining, new.quantity
      using errcode = 'check_violation';
  end if;

  if new.type in ('expired', 'disposal', 'adjustment')
     and coalesce(trim(new.reason), '') = '' then
    raise exception 'Pergerakan % wajib menyertakan alasan', new.type
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

-- ── Dispense FIFO: sisa batch memperhitungkan penyesuaian ───────────────────

create or replace function public.dispense_prescription(p_prescription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor  uuid := auth.uid();
  v_role   text;
  v_status text;
  v_item   record;
  v_batch  record;
  v_need   integer;
  v_take   integer;
  v_total  integer := 0;
  v_alloc  jsonb := '[]'::jsonb;
begin
  select s.role
    into v_role
    from public.staff s
   where s.id = v_actor
     and s.active;

  if v_role is null or v_role not in ('vet', 'paramedic') then
    raise exception 'Hanya dokter atau paramedis aktif yang boleh menyerahkan resep'
      using errcode = 'insufficient_privilege';
  end if;

  select p.status
    into v_status
    from public.prescriptions p
   where p.id = p_prescription_id
     for update;

  if not found then
    raise exception 'Resep tidak ditemukan'
      using errcode = 'no_data_found';
  end if;

  if v_status <> 'final' then
    raise exception 'Hanya resep berstatus final yang bisa diserahkan (status: %)', v_status
      using errcode = 'check_violation';
  end if;

  for v_item in
    select pi.drug_id, pi.drug_name_snapshot, pi.quantity
      from public.prescription_items pi
     where pi.prescription_id = p_prescription_id
     order by pi.created_at, pi.id
  loop
    v_need := v_item.quantity;

    for v_batch in
      select b.id,
             b.expiry_date,
             coalesce((
               select sum(m.quantity * app.stock_direction(m.type, m.adjustment_sign))
                 from public.stock_movements m
                where m.batch_id = b.id
             ), 0)::integer as remaining
        from public.drug_batches b
       where b.drug_id = v_item.drug_id
         and b.expiry_date >= current_date
       order by b.expiry_date, b.received_at, b.id
         for update of b
    loop
      exit when v_need <= 0;
      if v_batch.remaining <= 0 then
        continue;
      end if;

      v_take := least(v_need, v_batch.remaining);

      insert into public.stock_movements
        (drug_id, batch_id, type, quantity, reason, ref_type, ref_id, created_by)
      values
        (v_item.drug_id, v_batch.id, 'out', v_take,
         'Dispense resep: ' || v_item.drug_name_snapshot,
         'prescription', p_prescription_id, v_actor);

      v_need  := v_need - v_take;
      v_total := v_total + v_take;

      v_alloc := v_alloc || jsonb_build_object(
        'drug_id', v_item.drug_id,
        'batch_id', v_batch.id,
        'quantity', v_take,
        'expiry_date', v_batch.expiry_date
      );
    end loop;

    if v_need > 0 then
      raise exception 'Stok % tidak cukup: kurang % unit', v_item.drug_name_snapshot, v_need
        using errcode = 'check_violation';
    end if;
  end loop;

  update public.prescriptions
     set status = 'dispensed',
         dispensed_at = now(),
         dispensed_by = v_actor
   where id = p_prescription_id;

  return jsonb_build_object(
    'prescription_id', p_prescription_id,
    'total_quantity', v_total,
    'allocations', v_alloc
  );
end;
$$;

-- ── Terima stok: batch + pergerakan 'in' dalam satu transaksi ───────────────

create or replace function public.receive_drug_batch(
  p_drug_id uuid,
  p_batch_number text,
  p_expiry_date date,
  p_quantity integer,
  p_unit_cost bigint,
  p_supplier text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor    uuid := auth.uid();
  v_role     text;
  v_batch_id uuid;
begin
  select s.role
    into v_role
    from public.staff s
   where s.id = v_actor
     and s.active;

  if v_role is null or v_role not in ('owner', 'admin', 'vet', 'paramedic') then
    raise exception 'Hanya staf farmasi aktif yang boleh menerima stok'
      using errcode = 'insufficient_privilege';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Jumlah stok harus lebih dari 0'
      using errcode = 'check_violation';
  end if;

  if p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Harga satuan tidak boleh negatif'
      using errcode = 'check_violation';
  end if;

  if p_expiry_date is null then
    raise exception 'Tanggal kedaluwarsa wajib diisi'
      using errcode = 'check_violation';
  end if;

  if not exists (
    select 1 from public.drugs d where d.id = p_drug_id and d.active
  ) then
    raise exception 'Obat tidak ditemukan atau sudah nonaktif'
      using errcode = 'no_data_found';
  end if;

  insert into public.drug_batches
    (drug_id, batch_number, expiry_date, quantity_received, unit_cost, supplier, created_by)
  values
    (p_drug_id, nullif(trim(p_batch_number), ''), p_expiry_date, p_quantity,
     p_unit_cost, nullif(trim(p_supplier), ''), v_actor)
  returning id into v_batch_id;

  insert into public.stock_movements
    (drug_id, batch_id, type, quantity, reason, ref_type, ref_id, created_by)
  values
    (p_drug_id, v_batch_id, 'in', p_quantity, 'Penerimaan stok',
     'batch', v_batch_id, v_actor);

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'drug_id', p_drug_id,
    'quantity', p_quantity
  );
end;
$$;

comment on function public.receive_drug_batch(uuid, text, date, integer, bigint, text) is
  'Menerima stok baru: membuat batch dan pergerakan in dalam satu transaksi.';

-- ── Penyesuaian stok (stock opname) ─────────────────────────────────────────

create or replace function public.adjust_stock(
  p_batch_id uuid,
  p_quantity integer,
  p_direction smallint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor     uuid := auth.uid();
  v_role      text;
  v_batch     record;
  v_movement  uuid;
  v_remaining integer;
begin
  select s.role
    into v_role
    from public.staff s
   where s.id = v_actor
     and s.active;

  if v_role is null or v_role not in ('owner', 'admin', 'vet', 'paramedic') then
    raise exception 'Hanya staf farmasi aktif yang boleh menyesuaikan stok'
      using errcode = 'insufficient_privilege';
  end if;

  if p_direction is null or p_direction not in (-1, 1) then
    raise exception 'Arah penyesuaian harus +1 (tambah) atau -1 (kurangi)'
      using errcode = 'check_violation';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Jumlah penyesuaian harus lebih dari 0'
      using errcode = 'check_violation';
  end if;

  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Alasan penyesuaian wajib diisi'
      using errcode = 'check_violation';
  end if;

  select b.id, b.drug_id
    into v_batch
    from public.drug_batches b
   where b.id = p_batch_id
     for update;

  if not found then
    raise exception 'Batch tidak ditemukan'
      using errcode = 'no_data_found';
  end if;

  select coalesce(sum(m.quantity * app.stock_direction(m.type, m.adjustment_sign)), 0)
    into v_remaining
    from public.stock_movements m
   where m.batch_id = p_batch_id;

  if p_direction = -1 and v_remaining < p_quantity then
    raise exception 'Stok batch tidak cukup: tersedia %, diminta %', v_remaining, p_quantity
      using errcode = 'check_violation';
  end if;

  insert into public.stock_movements
    (drug_id, batch_id, type, quantity, reason, adjustment_sign, ref_type, ref_id, created_by)
  values
    (v_batch.drug_id, p_batch_id, 'adjustment', p_quantity, trim(p_reason),
     p_direction, 'adjustment', p_batch_id, v_actor)
  returning id into v_movement;

  return jsonb_build_object(
    'movement_id', v_movement,
    'batch_id', p_batch_id,
    'remaining', v_remaining + (p_direction * p_quantity)
  );
end;
$$;

comment on function public.adjust_stock(uuid, integer, smallint, text) is
  'Mencatat penyesuaian stok (+/−) pada satu batch beserta alasannya.';

-- ── Hak eksekusi ────────────────────────────────────────────────────────────

revoke execute on function public.receive_drug_batch(uuid, text, date, integer, bigint, text)
  from public, anon;
revoke execute on function public.adjust_stock(uuid, integer, smallint, text)
  from public, anon;

grant execute on function public.receive_drug_batch(uuid, text, date, integer, bigint, text)
  to authenticated, service_role;
grant execute on function public.adjust_stock(uuid, integer, smallint, text)
  to authenticated, service_role;
