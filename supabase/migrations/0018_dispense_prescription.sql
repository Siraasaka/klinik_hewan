-- 0018 — Dispense resep: potong stok FIFO lewat ledger + proteksi status
--
-- Aturan yang ditegakkan:
--   1. Hanya dokter/paramedis aktif yang boleh menyerahkan resep.
--   2. Hanya resep berstatus final yang bisa diserahkan.
--   3. Stok dipotong FIFO (batch kedaluwarsa terdekat lebih dulu), hanya lewat
--      `stock_movements` dengan ref_type='prescription' dan ref_id=prescription_id.
--   4. Penyerahan + seluruh pemotongan stok berjalan dalam SATU transaksi.
--   5. Status `dispensed` tanpa jejak stok / tanpa pelaku yang sah ditolak trigger.

-- ── Indeks referensi ledger ─────────────────────────────────────────────────

create index if not exists stock_movements_ref_idx
  on public.stock_movements (ref_type, ref_id);

-- ── Dispense FIFO (satu transaksi) ──────────────────────────────────────────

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
  -- Peran dibaca dari sesi, bukan dari argumen pemanggil.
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
               select sum(m.quantity * app.stock_direction(m.type))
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

comment on function public.dispense_prescription(uuid) is
  'Menyerahkan resep final dan memotong stok FIFO lewat stock_movements dalam satu transaksi.';

revoke execute on function public.dispense_prescription(uuid) from public, anon;
grant execute on function public.dispense_prescription(uuid) to authenticated;

-- ── Trigger resep: dispensed wajib punya jejak ledger ───────────────────────

create or replace function app.prescriptions_append_only()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Resep tidak boleh dihapus; batalkan dengan status cancelled'
      using errcode = 'restrict_violation';
  end if;

  if tg_op = 'UPDATE' then
    -- Kolom identitas klinis tidak boleh diubah.
    if old.visit_id is distinct from new.visit_id
       or old.pet_id is distinct from new.pet_id
       or old.vet_id is distinct from new.vet_id
       or old.created_at is distinct from new.created_at then
      raise exception 'Kolom klinis resep tidak boleh diubah'
        using errcode = 'restrict_violation';
    end if;

    -- Transisi status yang sah saja.
    if old.status is distinct from new.status then
      if not (
        (old.status = 'draft' and new.status in ('final', 'cancelled'))
        or (old.status = 'final' and new.status in ('dispensed', 'cancelled'))
      ) then
        raise exception 'Transisi status resep % → % tidak sah', old.status, new.status
          using errcode = 'check_violation';
      end if;

      -- Dispense hanya sah bila stok benar-benar dipotong oleh pelaku berwenang.
      if new.status = 'dispensed' then
        if new.dispensed_at is null or new.dispensed_by is null then
          raise exception 'Resep dispensed wajib menyertakan dispensed_at dan dispensed_by'
            using errcode = 'check_violation';
        end if;

        if not exists (
          select 1
            from public.stock_movements m
           where m.ref_type = 'prescription'
             and m.ref_id = new.id
        ) then
          raise exception 'Resep tidak boleh dispensed tanpa pemotongan stok (stock_movements)'
            using errcode = 'check_violation';
        end if;

        if not exists (
          select 1
            from public.staff s
           where s.id = new.dispensed_by
             and s.active
             and s.role in ('vet', 'paramedic')
        ) then
          raise exception 'Dispense hanya boleh dicatat oleh dokter/paramedis aktif'
            using errcode = 'check_violation';
        end if;
      end if;
    end if;

    -- Kolom dispense hanya boleh diisi saat transisi final → dispensed.
    if not (old.status = 'final' and new.status = 'dispensed') then
      if old.dispensed_at is distinct from new.dispensed_at
         or old.dispensed_by is distinct from new.dispensed_by then
        raise exception 'Kolom dispense hanya boleh diisi saat menyerahkan resep'
          using errcode = 'restrict_violation';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function app.prescriptions_append_only() from public, anon, authenticated;
