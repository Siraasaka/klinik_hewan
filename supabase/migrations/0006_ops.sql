-- 0006 — Vaksinasi, rawat inap/penitipan, grooming

-- ── Vaksin ──────────────────────────────────────────────────────────────────

create table public.vaccine_programs (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique,
  name                  text not null,
  species               text check (species in ('kucing', 'anjing', 'kelinci', 'burung', 'lainnya')),
  booster_interval_days integer check (booster_interval_days > 0),
  is_core               boolean not null default true,
  active                boolean not null default true,
  notes                 text
);

create table public.vaccinations (
  id                 uuid primary key default gen_random_uuid(),
  pet_id             uuid not null references public.pets (id) on delete restrict,
  program_id         uuid not null references public.vaccine_programs (id) on delete restrict,
  visit_id           uuid references public.visits (id) on delete set null,
  batch_id           uuid references public.drug_batches (id) on delete set null,
  administered_on    date not null default current_date,
  administered_by    uuid references public.staff (id),
  next_due_on        date,
  certificate_number text,
  notes              text,
  created_at         timestamptz not null default now()
);

create index vaccinations_pet_idx on public.vaccinations (pet_id, administered_on desc);
create index vaccinations_due_idx on public.vaccinations (next_due_on) where next_due_on is not null;

-- Tanggal booster dihitung otomatis dari interval program, kecuali diisi manual.
create or replace function app.set_vaccine_due()
returns trigger
language plpgsql
as $$
declare
  v_interval integer;
begin
  if new.next_due_on is not null then
    return new;
  end if;

  select booster_interval_days into v_interval
    from public.vaccine_programs where id = new.program_id;

  if v_interval is not null then
    new.next_due_on := new.administered_on + v_interval;
  end if;

  return new;
end;
$$;

create trigger vaccinations_set_due
  before insert or update on public.vaccinations
  for each row execute function app.set_vaccine_due();

-- ── Rawat inap & penitipan ──────────────────────────────────────────────────

create table public.kennels (
  id        uuid primary key default gen_random_uuid(),
  code      text not null unique,
  kind      text not null default 'inap' check (kind in ('inap', 'penitipan', 'isolasi')),
  capacity  integer not null default 1 check (capacity > 0),
  notes     text,
  active    boolean not null default true
);

create table public.boarding_stays (
  id           uuid primary key default gen_random_uuid(),
  pet_id       uuid not null references public.pets (id) on delete restrict,
  kennel_id    uuid references public.kennels (id) on delete set null,
  kind         text not null default 'inap' check (kind in ('inap', 'penitipan')),
  visit_id     uuid references public.visits (id) on delete set null,
  admitted_at  timestamptz not null default now(),
  discharged_at timestamptz,
  daily_rate   bigint not null default 0 check (daily_rate >= 0),
  status       text not null default 'active'
                 check (status in ('active', 'discharged', 'cancelled')),
  notes        text,
  created_by   uuid references public.staff (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint boarding_stays_period check (discharged_at is null or discharged_at >= admitted_at)
);

create index boarding_stays_active_idx on public.boarding_stays (status, kennel_id);
create index boarding_stays_pet_idx on public.boarding_stays (pet_id, admitted_at desc);

create trigger boarding_stays_set_updated_at
  before update on public.boarding_stays
  for each row execute function app.set_updated_at();

-- Catatan harian: nafsu makan, suhu, obat, foto. Append-only.
create table public.boarding_logs (
  id          uuid primary key default gen_random_uuid(),
  stay_id     uuid not null references public.boarding_stays (id) on delete cascade,
  kind        text not null default 'note'
                check (kind in ('note', 'feeding', 'medication', 'vitals', 'photo')),
  body        text,
  photo_path  text,
  recorded_by uuid references public.staff (id),
  recorded_at timestamptz not null default now()
);

create index boarding_logs_stay_idx on public.boarding_logs (stay_id, recorded_at desc);

create trigger boarding_logs_append_only
  before update or delete on public.boarding_logs
  for each row execute function app.prevent_mutation();

-- ── Grooming ────────────────────────────────────────────────────────────────

create table public.grooming_bookings (
  id           uuid primary key default gen_random_uuid(),
  pet_id       uuid not null references public.pets (id) on delete restrict,
  service_id   uuid references public.services (id) on delete set null,
  groomer_id   uuid references public.staff (id) on delete set null,
  scheduled_at timestamptz not null,
  status       text not null default 'booked'
                 check (status in ('booked', 'in_progress', 'done', 'cancelled', 'no_show')),
  notes        text,
  price        bigint check (price >= 0),
  invoice_id   uuid references public.invoices (id) on delete set null,
  created_by   uuid references public.staff (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index grooming_bookings_schedule_idx on public.grooming_bookings (scheduled_at);

create trigger grooming_bookings_set_updated_at
  before update on public.grooming_bookings
  for each row execute function app.set_updated_at();
