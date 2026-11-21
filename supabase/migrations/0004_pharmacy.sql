-- 0004 — Farmasi: obat, batch, ledger stok, resep

-- ── Helper peran ────────────────────────────────────────────────────────────
-- security definer agar bisa dipakai trigger tanpa terhalang RLS.

create or replace function app.is_vet(p_staff uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.staff s
     where s.id = p_staff and s.role = 'vet' and s.active
  );
$$;

-- ── Master obat ─────────────────────────────────────────────────────────────

create table public.drugs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  generic    text,
  form       text not null check (form in (
               'tablet', 'kapsul', 'sirup', 'injeksi', 'salep', 'tetes', 'lainnya')),
  strength   text,
  unit       text not null default 'pcs',
  min_stock  integer not null default 0 check (min_stock >= 0),
  active     boolean not null default true,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index drugs_name_idx on public.drugs (lower(name));

create trigger drugs_set_updated_at
  before update on public.drugs
  for each row execute function app.set_updated_at();

-- Batch menyimpan jumlah yang PERNAH masuk. Stok berjalan dihitung dari ledger.
create table public.drug_batches (
  id                uuid primary key default gen_random_uuid(),
  drug_id           uuid not null references public.drugs (id) on delete restrict,
  batch_number      text,
  expiry_date       date not null,
  quantity_received integer not null check (quantity_received > 0),
  unit_cost         bigint not null default 0 check (unit_cost >= 0),
  supplier          text,
  received_at       timestamptz not null default now(),
  created_by        uuid references public.staff (id)
);

create index drug_batches_drug_idx on public.drug_batches (drug_id, expiry_date);

-- ── Ledger stok (append-only) ───────────────────────────────────────────────

create table public.stock_movements (
  id         uuid primary key default gen_random_uuid(),
  drug_id    uuid not null references public.drugs (id) on delete restrict,
  batch_id   uuid not null references public.drug_batches (id) on delete restrict,
  type       text not null check (type in ('in', 'out', 'return', 'expired', 'disposal')),
  quantity   integer not null check (quantity > 0),
  reason     text,
  ref_type   text,
  ref_id     uuid,
  created_by uuid references public.staff (id),
  created_at timestamptz not null default now()
);

create index stock_movements_batch_idx on public.stock_movements (batch_id);
create index stock_movements_drug_idx on public.stock_movements (drug_id, created_at desc);

create trigger stock_movements_append_only
  before update or delete on public.stock_movements
  for each row execute function app.prevent_mutation();

-- Arah pergerakan: masuk (+) atau keluar (−).
create or replace function app.stock_direction(p_type text)
returns integer
language sql
immutable
as $$
  select case when p_type in ('in', 'return') then 1 else -1 end;
$$;

-- Menolak pengeluaran melebihi stok batch. Lock baris batch agar dua
-- transaksi bersamaan tidak bisa sama-sama lolos.
create or replace function app.check_stock_available()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  remaining integer;
begin
  perform 1 from public.drug_batches where id = new.batch_id for update;

  select coalesce(sum(quantity * app.stock_direction(type)), 0)
    into remaining
    from public.stock_movements
   where batch_id = new.batch_id;

  if new.type in ('out', 'expired', 'disposal') and remaining < new.quantity then
    raise exception 'Stok batch tidak cukup: tersedia %, diminta %', remaining, new.quantity
      using errcode = 'check_violation';
  end if;

  if new.type in ('expired', 'disposal') and coalesce(new.reason, '') = '' then
    raise exception 'Pergerakan % wajib menyertakan alasan', new.type
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger stock_movements_check_available
  before insert on public.stock_movements
  for each row execute function app.check_stock_available();

-- ── Resep ───────────────────────────────────────────────────────────────────

create table public.prescriptions (
  id           uuid primary key default gen_random_uuid(),
  visit_id     uuid not null references public.visits (id) on delete restrict,
  pet_id       uuid not null references public.pets (id) on delete restrict,
  vet_id       uuid not null references public.staff (id),
  status       text not null default 'draft'
                 check (status in ('draft', 'final', 'dispensed', 'cancelled')),
  notes        text,
  dispensed_at timestamptz,
  dispensed_by uuid references public.staff (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index prescriptions_visit_idx on public.prescriptions (visit_id);
create index prescriptions_pet_idx on public.prescriptions (pet_id, created_at desc);

create trigger prescriptions_set_updated_at
  before update on public.prescriptions
  for each row execute function app.set_updated_at();

create table public.prescription_items (
  id                   uuid primary key default gen_random_uuid(),
  prescription_id      uuid not null references public.prescriptions (id) on delete cascade,
  drug_id              uuid not null references public.drugs (id) on delete restrict,
  drug_name_snapshot   text not null,
  -- Saran sistem (mg/kg × berat). BUKAN keputusan.
  calculated_dose_mg   numeric(10, 3),
  -- Angka yang dipakai. Wajib diisi dokter sebelum resep difinalkan.
  approved_dose_mg     numeric(10, 3) check (approved_dose_mg > 0),
  approved_dose_ml     numeric(10, 3),
  approved_by          uuid references public.staff (id),
  approved_at          timestamptz,
  frequency            text,
  duration_days        integer check (duration_days > 0),
  quantity             integer not null check (quantity > 0),
  instructions         text,
  created_at           timestamptz not null default now()
);

create index prescription_items_prescription_idx
  on public.prescription_items (prescription_id);

-- Hanya dokter yang boleh menyetujui dosis.
create or replace function app.check_dose_approver()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.approved_by is not null and not app.is_vet(new.approved_by) then
    raise exception 'Dosis hanya boleh disetujui oleh dokter hewan aktif'
      using errcode = 'check_violation';
  end if;

  if new.approved_dose_mg is not null and new.approved_by is null then
    raise exception 'approved_dose_mg wajib disertai approved_by'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger prescription_items_check_approver
  before insert or update on public.prescription_items
  for each row execute function app.check_dose_approver();

-- Resep tidak bisa final tanpa dosis yang disetujui.
create or replace function app.require_approved_doses()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'final' and old.status is distinct from 'final' then
    if not exists (
      select 1 from public.prescription_items
       where prescription_id = new.id
    ) then
      raise exception 'Resep kosong tidak bisa difinalkan' using errcode = 'check_violation';
    end if;

    if exists (
      select 1 from public.prescription_items
       where prescription_id = new.id
         and (approved_dose_mg is null or approved_by is null)
    ) then
      raise exception 'Semua item resep wajib punya dosis dan approver dokter sebelum final'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger prescriptions_require_approved_doses
  before update on public.prescriptions
  for each row execute function app.require_approved_doses();
