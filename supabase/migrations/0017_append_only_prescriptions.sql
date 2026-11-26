-- 0017 — Proteksi append-only & invariant resep untuk prescriptions/prescription_items
-- Per ADR 0004: rekam medis append-only. Resep mengikuti rekam medis induk.
--
-- Aturan yang ditegakkan di DB (bukan hanya UI):
--   1. Resep tidak bisa dihapus; hanya status/notes/dispensed_* yang boleh berubah.
--   2. Transisi status resep dibatasi: draft→final/cancelled, final→dispensed/cancelled.
--   3. Item resep hanya bisa ditambahkan saat resep draft.
--   4. Dosis hanya bisa disetujui sekali (approved_* immutable setelah terisi).

-- ── Prescriptions ───────────────────────────────────────────────────────────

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
    end if;
  end if;

  return new;
end;
$$;

create trigger prescriptions_append_only
  before update or delete on public.prescriptions
  for each row execute function app.prescriptions_append_only();

-- ── Prescription Items ──────────────────────────────────────────────────────

create or replace function app.prescription_items_append_only()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- INSERT: hanya ke resep draft (mencegah resep final memperoleh item tanpa dosis).
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.prescriptions
       where id = new.prescription_id and status = 'draft'
    ) then
      raise exception 'Item hanya bisa ditambahkan ke resep berstatus draft'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    raise exception 'Item resep tidak boleh dihapus; batalkan resep atau buat revisi'
      using errcode = 'restrict_violation';
  end if;

  -- UPDATE: dosis bersifat keputusan final — sekali disetujui tidak boleh diubah.
  if old.approved_dose_mg is not null or old.approved_by is not null then
    raise exception 'Dosis yang sudah disetujui tidak boleh diubah; buat item/resep baru'
      using errcode = 'restrict_violation';
  end if;

  -- Dosis hanya boleh disetujui saat resep masih draft.
  if not exists (
    select 1 from public.prescriptions
     where id = new.prescription_id and status = 'draft'
  ) then
    raise exception 'Dosis hanya bisa disetujui saat resep berstatus draft'
      using errcode = 'check_violation';
  end if;

  -- Selain approved_*, kolom item tidak boleh berubah.
  if old.prescription_id is distinct from new.prescription_id
     or old.drug_id is distinct from new.drug_id
     or old.drug_name_snapshot is distinct from new.drug_name_snapshot
     or old.calculated_dose_mg is distinct from new.calculated_dose_mg
     or old.frequency is distinct from new.frequency
     or old.duration_days is distinct from new.duration_days
     or old.quantity is distinct from new.quantity
     or old.instructions is distinct from new.instructions
     or old.created_at is distinct from new.created_at then
    raise exception 'Item resep tidak boleh diubah; buat item baru atau batalkan resep'
      using errcode = 'restrict_violation';
  end if;

  return new;
end;
$$;

create trigger prescription_items_append_only
  before insert or update or delete on public.prescription_items
  for each row execute function app.prescription_items_append_only();

-- ── Hak eksekusi fungsi trigger ─────────────────────────────────────────────
-- Konsisten dengan 0010: fungsi trigger tidak boleh dipanggil lewat Data API.

revoke execute on function app.prescriptions_append_only() from public, anon, authenticated;
revoke execute on function app.prescription_items_append_only() from public, anon, authenticated;
