-- 0072 — Invoice manual + penjualan obat
--
-- Invoice manual tidak terikat kunjungan/antrean. Penjualan obat dari invoice
-- menulis `stock_movements` (bukan UPDATE stok) dan memakai alokasi FEFO.
-- Menghapus item obat mengembalikan stok lewat pergerakan `return`.

-- ── Invoice manual ──────────────────────────────────────────────────────────

create or replace function public.create_manual_invoice(p_pet_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor  uuid := auth.uid();
  v_role   text := app.current_staff_role();
  v_pet    record;
  v_client record;
  v_number text;
  v_id     uuid;
begin
  if v_role is null or v_role not in ('admin', 'receptionist') then
    raise exception 'Hanya admin/resepsionis aktif yang boleh membuat invoice manual'
      using errcode = 'insufficient_privilege';
  end if;

  select p.id, p.client_id, p.archived_at
    into v_pet
    from public.pets p
   where p.id = p_pet_id;

  if not found then
    raise exception 'Hewan tidak ditemukan'
      using errcode = 'no_data_found';
  end if;
  if v_pet.archived_at is not null then
    raise exception 'Hewan sudah diarsipkan'
      using errcode = 'check_violation';
  end if;

  select c.id, c.archived_at
    into v_client
    from public.clients c
   where c.id = v_pet.client_id;

  if not found then
    raise exception 'Klien tidak ditemukan'
      using errcode = 'no_data_found';
  end if;
  if v_client.archived_at is not null then
    raise exception 'Klien sudah diarsipkan'
      using errcode = 'check_violation';
  end if;

  v_number := 'INV-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD') || '-' ||
              lpad(nextval('public.invoice_number_seq')::text, 4, '0');

  insert into public.invoices
    (number, visit_id, client_id, pet_id, status, subtotal, discount, tax, total, paid_amount, issued_at, created_by)
  values
    (v_number, null, v_pet.client_id, v_pet.id, 'issued', 0, 0, 0, 0, 0, now(), v_actor)
  returning id into v_id;

  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, after)
  values (
    v_actor, v_role, 'invoice.create', 'invoices', v_id,
    jsonb_build_object(
      'number', v_number,
      'client_id', v_pet.client_id,
      'pet_id', v_pet.id,
      'visit_id', null,
      'manual', true
    )
  );

  return jsonb_build_object('invoice_id', v_id, 'number', v_number);
end;
$$;

comment on function public.create_manual_invoice(uuid) is
  'Membuat invoice tanpa kunjungan untuk satu hewan; item ditambahkan setelahnya.';

-- ── Daftar obat yang bisa dijual ────────────────────────────────────────────

create or replace function public.list_sellable_drugs()
returns table (
  id       uuid,
  name     text,
  form     text,
  strength text,
  unit     text,
  stock    integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := app.current_staff_role();
begin
  if v_role is null or v_role not in ('admin', 'receptionist') then
    raise exception 'Hanya kasir aktif yang boleh melihat daftar obat jual'
      using errcode = 'insufficient_privilege';
  end if;

  return query
    select d.id, d.name, d.form, d.strength, d.unit,
           coalesce(sum(r.remaining) filter (where r.expiry_date >= current_date), 0)::integer
      from public.drugs d
      left join public.v_batch_remaining r on r.drug_id = d.id
     where d.active
     group by d.id, d.name, d.form, d.strength, d.unit
    having coalesce(sum(r.remaining) filter (where r.expiry_date >= current_date), 0) > 0
     order by d.name;
end;
$$;

comment on function public.list_sellable_drugs() is
  'Obat aktif dengan stok belum kedaluwarsa, untuk form penjualan kasir.';

-- ── Jual obat dari invoice ──────────────────────────────────────────────────

create or replace function public.sell_drug_for_invoice(
  p_invoice_id uuid,
  p_drug_id uuid,
  p_quantity integer,
  p_unit_price bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor      uuid := auth.uid();
  v_role       text := app.current_staff_role();
  v_invoice    public.invoices%rowtype;
  v_drug       record;
  v_item_id    uuid;
  v_sort       integer;
  v_available  integer;
  v_need       integer;
  v_take       integer;
  v_batch      record;
  v_description text;
begin
  if v_role is null or v_role not in ('admin', 'receptionist') then
    raise exception 'Hanya admin/resepsionis aktif yang boleh menjual obat'
      using errcode = 'insufficient_privilege';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Jumlah obat minimal 1'
      using errcode = 'check_violation';
  end if;
  if p_unit_price is null or p_unit_price < 0 then
    raise exception 'Harga obat tidak boleh negatif'
      using errcode = 'check_violation';
  end if;

  select * into v_invoice
    from public.invoices
   where id = p_invoice_id
   for update;

  if not found then
    raise exception 'Invoice tidak ditemukan'
      using errcode = 'no_data_found';
  end if;
  if v_invoice.status in ('paid', 'void')
     or v_invoice.paid_amount > 0
     or exists (
       select 1 from public.payments p
        where p.invoice_id = v_invoice.id
          and p.status in ('pending', 'confirmed')
     ) then
    raise exception 'Obat hanya bisa dijual sebelum pembayaran pertama'
      using errcode = 'restrict_violation';
  end if;

  select d.id, d.name, d.unit
    into v_drug
    from public.drugs d
   where d.id = p_drug_id
     and d.active;

  if not found then
    raise exception 'Obat tidak ditemukan atau tidak aktif'
      using errcode = 'no_data_found';
  end if;

  select coalesce(sum(r.remaining), 0)::integer
    into v_available
    from public.v_batch_remaining r
   where r.drug_id = p_drug_id
     and r.expiry_date >= current_date;

  if v_available < p_quantity then
    raise exception 'Stok % tidak cukup: tersedia % %', v_drug.name, v_available, v_drug.unit
      using errcode = 'check_violation';
  end if;

  select coalesce(max(sort_order), -1) + 1
    into v_sort
    from public.invoice_items
   where invoice_id = v_invoice.id;

  v_description := 'Obat: ' || v_drug.name;

  -- Item dibuat dulu agar pergerakan stok bisa menunjuk ke item; bila stok
  -- kurang, seluruh transaksi (termasuk item) di-rollback.
  insert into public.invoice_items
    (invoice_id, description, unit_price, quantity, ref_type, ref_id, sort_order)
  values
    (v_invoice.id, v_description, p_unit_price, p_quantity, 'drug', p_drug_id, v_sort)
  returning id into v_item_id;

  v_need := p_quantity;

  for v_batch in
    select b.id,
           coalesce((
             select sum(m.quantity * app.stock_direction(m.type, m.adjustment_sign))
               from public.stock_movements m
              where m.batch_id = b.id
           ), 0)::integer as remaining
      from public.drug_batches b
     where b.drug_id = p_drug_id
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
      (p_drug_id, v_batch.id, 'out', v_take,
       'Jual obat invoice ' || v_invoice.number,
       'invoice_item', v_item_id, v_actor);

    v_need := v_need - v_take;
  end loop;

  if v_need > 0 then
    raise exception 'Stok % tidak cukup: kurang % %', v_drug.name, v_need, v_drug.unit
      using errcode = 'check_violation';
  end if;

  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, after)
  values (
    v_actor, v_role, 'invoice.item_add', 'invoice_items', v_item_id,
    jsonb_build_object(
      'invoice_id', v_invoice.id,
      'drug_id', p_drug_id,
      'description', v_description,
      'quantity', p_quantity,
      'unit_price', p_unit_price,
      'stock_deducted', true
    )
  );

  return jsonb_build_object(
    'invoice_id', v_invoice.id,
    'item_id', v_item_id,
    'quantity', p_quantity
  );
end;
$$;

comment on function public.sell_drug_for_invoice(uuid, uuid, integer, bigint) is
  'Menambah item obat ke invoice dan memotong stok FEFO dalam satu transaksi.';

-- ── Hapus item + kembalikan stok ────────────────────────────────────────────

create or replace function public.remove_invoice_item(p_item_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor    uuid := auth.uid();
  v_role     text := app.current_staff_role();
  v_item     public.invoice_items%rowtype;
  v_invoice  public.invoices%rowtype;
  v_movement record;
  v_returned integer := 0;
begin
  if v_role is null or v_role not in ('admin', 'receptionist') then
    raise exception 'Hanya admin/resepsionis aktif yang boleh menghapus item invoice'
      using errcode = 'insufficient_privilege';
  end if;

  select * into v_item
    from public.invoice_items
   where id = p_item_id
   for update;

  if not found then
    raise exception 'Item invoice tidak ditemukan'
      using errcode = 'no_data_found';
  end if;

  select * into v_invoice
    from public.invoices
   where id = v_item.invoice_id
   for update;

  if not found then
    raise exception 'Invoice tidak ditemukan'
      using errcode = 'no_data_found';
  end if;
  if v_invoice.status in ('paid', 'void')
     or v_invoice.paid_amount > 0
     or exists (
       select 1 from public.payments p
        where p.invoice_id = v_invoice.id
          and p.status in ('pending', 'confirmed')
     ) then
    raise exception 'Item invoice hanya bisa dihapus sebelum pembayaran pertama'
      using errcode = 'restrict_violation';
  end if;

  if v_item.ref_type = 'drug' then
    if v_item.ref_id is null then
      raise exception 'Item obat tidak punya referensi obat'
        using errcode = 'check_violation';
    end if;

    for v_movement in
      select batch_id,
             sum(case
                   when type = 'out' then quantity
                   when type = 'return' then -quantity
                   else 0
                 end)::integer as quantity
        from public.stock_movements
       where ref_id = p_item_id
         and ref_type in ('invoice_item', 'invoice_item_return')
       group by batch_id
      having sum(case
                   when type = 'out' then quantity
                   when type = 'return' then -quantity
                   else 0
                 end) > 0
    loop
      insert into public.stock_movements
        (drug_id, batch_id, type, quantity, reason, ref_type, ref_id, created_by)
      values
        (v_item.ref_id, v_movement.batch_id, 'return', v_movement.quantity,
         'Batal jual: ' || v_item.description,
         'invoice_item_return', p_item_id, v_actor);

      v_returned := v_returned + v_movement.quantity;
    end loop;
  end if;

  delete from public.invoice_items where id = p_item_id;

  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, before)
  values (
    v_actor, v_role, 'invoice.item_remove', 'invoice_items', p_item_id,
    jsonb_build_object(
      'invoice_id', v_invoice.id,
      'description', v_item.description,
      'quantity', v_item.quantity,
      'unit_price', v_item.unit_price,
      'ref_type', v_item.ref_type,
      'stock_returned', v_returned
    )
  );

  return v_item.invoice_id;
end;
$$;

comment on function public.remove_invoice_item(uuid) is
  'Hapus item invoice; item obat mengembalikan stok batch asal lewat ledger.';

-- ── Penjaga integritas stok ↔ item invoice ──────────────────────────────────

create or replace function app.guard_drug_invoice_item()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_net integer;
begin
  if tg_op = 'UPDATE' then
    if old.ref_type is distinct from new.ref_type
       or old.ref_id is distinct from new.ref_id then
      raise exception 'Referensi item invoice tidak boleh diubah'
        using errcode = 'restrict_violation';
    end if;

    if old.ref_type = 'drug' then
      if old.quantity is distinct from new.quantity then
        raise exception 'Jumlah item obat terkunci karena stok sudah dipotong'
          using errcode = 'restrict_violation';
      end if;
      if old.description is distinct from new.description then
        raise exception 'Nama asli item obat tidak boleh diubah; gunakan label tampilan'
          using errcode = 'restrict_violation';
      end if;
    end if;
  elsif tg_op = 'DELETE' then
    if old.ref_type = 'drug' then
      select coalesce(sum(case
                            when type = 'out' then quantity
                            when type = 'return' then -quantity
                            else 0
                          end), 0)::integer
        into v_net
        from public.stock_movements
       where ref_id = old.id
         and ref_type in ('invoice_item', 'invoice_item_return');

      if v_net > 0 then
        raise exception 'Item obat masih memotong stok; hapus lewat tombol hapus item agar stok dikembalikan'
          using errcode = 'restrict_violation';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists invoice_items_guard_stock on public.invoice_items;
create trigger invoice_items_guard_stock
  before update or delete on public.invoice_items
  for each row execute function app.guard_drug_invoice_item();

create or replace function app.guard_invoice_void_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'void'
     and old.status is distinct from 'void'
     and exists (
       select 1 from public.invoice_items i
        where i.invoice_id = new.id
          and i.ref_type = 'drug'
     ) then
    raise exception 'Invoice berisi item obat; hapus item obat dulu agar stok dikembalikan'
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists invoices_guard_void_stock on public.invoices;
create trigger invoices_guard_void_stock
  before update on public.invoices
  for each row execute function app.guard_invoice_void_stock();

-- Item obat hanya boleh dibuat lewat RPC (security definer) yang memotong stok.
alter policy invoice_items_insert on public.invoice_items
  with check (
    (select app.has_role(array['admin', 'receptionist']))
    and ref_type is distinct from 'drug'
  );

-- ── Grant ───────────────────────────────────────────────────────────────────

revoke all on function public.create_manual_invoice(uuid) from public, anon;
grant execute on function public.create_manual_invoice(uuid) to authenticated;

revoke all on function public.list_sellable_drugs() from public, anon;
grant execute on function public.list_sellable_drugs() to authenticated;

revoke all on function public.sell_drug_for_invoice(uuid, uuid, integer, bigint) from public, anon;
grant execute on function public.sell_drug_for_invoice(uuid, uuid, integer, bigint) to authenticated;

revoke all on function public.remove_invoice_item(uuid) from public, anon;
grant execute on function public.remove_invoice_item(uuid) to authenticated;
