-- 0003 — Layanan, jadwal, kunjungan, rekam medis

-- ── Layanan & harga ─────────────────────────────────────────────────────────

create table public.services (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  name             text not null,
  category         text not null check (category in (
                     'konsultasi', 'vaksin', 'grooming', 'bedah',
                     'laboratorium', 'rawat_inap', 'penitipan', 'lainnya')),
  duration_minutes integer not null default 30 check (duration_minutes > 0),
  description      text,
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger services_set_updated_at
  before update on public.services
  for each row execute function app.set_updated_at();

-- Harga diberi versi. Invoice lama memakai snapshot, bukan harga terkini.
create table public.service_prices (
  id          uuid primary key default gen_random_uuid(),
  service_id  uuid not null references public.services (id) on delete cascade,
  price       bigint not null check (price >= 0),
  valid_from  date not null default current_date,
  valid_to    date,
  created_at  timestamptz not null default now(),
  constraint service_prices_period check (valid_to is null or valid_to > valid_from),
  constraint service_prices_unique unique (service_id, valid_from)
);

create index service_prices_lookup_idx
  on public.service_prices (service_id, valid_from desc);

-- ── Jadwal dokter ───────────────────────────────────────────────────────────

create table public.doctor_schedules (
  id           uuid primary key default gen_random_uuid(),
  staff_id     uuid not null references public.staff (id) on delete cascade,
  weekday      integer not null check (weekday between 0 and 6), -- 0 = Minggu
  start_time   time not null,
  end_time     time not null,
  slot_minutes integer not null default 30 check (slot_minutes > 0),
  active       boolean not null default true,
  constraint doctor_schedules_period check (end_time > start_time)
);

create index doctor_schedules_staff_idx on public.doctor_schedules (staff_id, weekday);

create table public.staff_time_off (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null references public.staff (id) on delete cascade,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  reason     text,
  created_at timestamptz not null default now(),
  constraint staff_time_off_period check (ends_at > starts_at)
);

-- ── Kunjungan (satu tabel, state machine) ───────────────────────────────────

create table public.visits (
  id                  uuid primary key default gen_random_uuid(),
  pet_id              uuid not null,
  owner_id            uuid not null,
  doctor_id           uuid references public.staff (id),
  service_id          uuid references public.services (id),
  status              text not null default 'booked' check (status in (
                        'booked', 'confirmed', 'checked_in', 'triaged', 'in_exam',
                        'treatment', 'awaiting_payment', 'paid', 'completed',
                        'cancelled', 'no_show', 'rescheduled')),
  priority            boolean not null default false,
  source              text not null default 'internal'
                        check (source in ('internal', 'public', 'walk_in')),
  scheduled_at        timestamptz,
  scheduled_end_at    timestamptz,
  checked_in_at       timestamptz,
  started_at          timestamptz,
  finished_at         timestamptz,
  queue_date          date,
  queue_number        integer check (queue_number > 0),
  chief_complaint     text,
  notes               text,
  cancellation_reason text,
  created_by          uuid references public.staff (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  -- Pemilik pada visit harus pemilik hewan yang benar.
  constraint visits_pet_owner_fk
    foreign key (pet_id, owner_id) references public.pets (id, owner_id)
);

create unique index visits_queue_unique
  on public.visits (queue_date, queue_number)
  where queue_number is not null;

create index visits_pet_idx on public.visits (pet_id, created_at desc);
create index visits_status_idx on public.visits (status);
create index visits_schedule_idx on public.visits (scheduled_at) where scheduled_at is not null;

create trigger visits_set_updated_at
  before update on public.visits
  for each row execute function app.set_updated_at();

-- ── Data klinis ─────────────────────────────────────────────────────────────

create table public.vitals (
  id                     uuid primary key default gen_random_uuid(),
  visit_id               uuid not null references public.visits (id) on delete cascade,
  pet_id                 uuid not null references public.pets (id) on delete cascade,
  temperature_c          numeric(4, 1) check (temperature_c between 20 and 50),
  heart_rate             integer check (heart_rate > 0),
  respiratory_rate       integer check (respiratory_rate > 0),
  weight_kg              numeric(5, 2) check (weight_kg > 0 and weight_kg <= 200),
  body_condition_score   integer check (body_condition_score between 1 and 9),
  mucous_membrane        text,
  capillary_refill_time  numeric(4, 1),
  pain_score             integer check (pain_score between 0 and 4),
  notes                  text,
  recorded_by            uuid references public.staff (id),
  recorded_at            timestamptz not null default now()
);

create index vitals_visit_idx on public.vitals (visit_id);
create index vitals_pet_idx on public.vitals (pet_id, recorded_at desc);

-- Rekam medis SOAP: append-only. Koreksi = baris baru dengan supersedes_id.
create table public.medical_records (
  id             uuid primary key default gen_random_uuid(),
  visit_id       uuid not null references public.visits (id) on delete restrict,
  pet_id         uuid not null references public.pets (id) on delete restrict,
  author_id      uuid not null references public.staff (id),
  subjective     text,
  objective      text,
  assessment     text,
  plan           text,
  follow_up_on   date,
  supersedes_id  uuid references public.medical_records (id),
  superseded_at  timestamptz,
  superseded_by  uuid references public.medical_records (id),
  created_at     timestamptz not null default now()
);

create index medical_records_visit_idx on public.medical_records (visit_id);
create index medical_records_pet_idx on public.medical_records (pet_id, created_at desc);

create trigger medical_records_guard
  before update or delete on public.medical_records
  for each row execute function app.medical_record_guard();

create trigger medical_records_mark_superseded
  after insert on public.medical_records
  for each row execute function app.mark_superseded();

create table public.diagnoses (
  id                uuid primary key default gen_random_uuid(),
  medical_record_id uuid not null references public.medical_records (id) on delete cascade,
  code              text,
  name              text not null,
  is_primary        boolean not null default false,
  notes             text
);

create index diagnoses_record_idx on public.diagnoses (medical_record_id);

create table public.treatments (
  id                uuid primary key default gen_random_uuid(),
  medical_record_id uuid not null references public.medical_records (id) on delete cascade,
  name              text not null,
  notes             text,
  performed_by      uuid references public.staff (id),
  performed_at      timestamptz not null default now()
);

create index treatments_record_idx on public.treatments (medical_record_id);
