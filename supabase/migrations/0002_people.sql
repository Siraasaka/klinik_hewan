-- 0002 — Orang, hewan, staf, pengaturan klinik

-- ── Staf ────────────────────────────────────────────────────────────────────
-- id = auth.users.id. Klien TIDAK ada di sini (lihat owner_users).

create table public.staff (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null,
  role       text not null check (role in ('owner', 'admin', 'receptionist', 'vet', 'paramedic')),
  title      text,
  phone      text,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger staff_set_updated_at
  before update on public.staff
  for each row execute function app.set_updated_at();

-- ── Pemilik hewan ───────────────────────────────────────────────────────────

create table public.owners (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null,
  phone      text not null,
  email      text,
  address    text,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index owners_phone_key on public.owners (phone);

create trigger owners_set_updated_at
  before update on public.owners
  for each row execute function app.set_updated_at();

-- Menautkan akun login klien ke data pemilik.
create table public.owner_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  owner_id   uuid not null references public.owners (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index owner_users_owner_idx on public.owner_users (owner_id);

-- ── Hewan ───────────────────────────────────────────────────────────────────
-- Pasien adalah hewan, bukan pemilik. Semua riwayat medis menempel di sini.

create table public.pets (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.owners (id) on delete restrict,
  name         text not null,
  species      text not null check (species in ('kucing', 'anjing', 'kelinci', 'burung', 'lainnya')),
  breed        text,
  sex          text not null default 'tidak_diketahui'
                 check (sex in ('jantan', 'betina', 'tidak_diketahui')),
  birth_date   date,
  weight_kg    numeric(5, 2) check (weight_kg > 0 and weight_kg <= 200),
  color        text,
  microchip    text,
  photo_path   text,
  notes        text,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Dipakai foreign key gabungan agar visit tidak bisa menunjuk owner yang salah.
  constraint pets_id_owner_unique unique (id, owner_id)
);

create index pets_owner_idx on public.pets (owner_id);
create index pets_name_idx on public.pets (lower(name));

create trigger pets_set_updated_at
  before update on public.pets
  for each row execute function app.set_updated_at();

-- Riwayat berat badan. pets.weight_kg hanyalah salinan berat terakhir.
create table public.pet_weights (
  id           uuid primary key default gen_random_uuid(),
  pet_id       uuid not null references public.pets (id) on delete cascade,
  weight_kg    numeric(5, 2) not null check (weight_kg > 0 and weight_kg <= 200),
  measured_at  timestamptz not null default now(),
  recorded_by  uuid references public.staff (id)
);

create index pet_weights_pet_idx on public.pet_weights (pet_id, measured_at desc);

-- ── Peringatan klinis ───────────────────────────────────────────────────────

create table public.pet_allergies (
  id          uuid primary key default gen_random_uuid(),
  pet_id      uuid not null references public.pets (id) on delete cascade,
  allergen    text not null,
  reaction    text,
  severity    text not null default 'sedang' check (severity in ('ringan', 'sedang', 'berat')),
  active      boolean not null default true,
  recorded_by uuid references public.staff (id),
  recorded_at timestamptz not null default now()
);

create index pet_allergies_pet_idx on public.pet_allergies (pet_id) where active;

create table public.pet_conditions (
  id            uuid primary key default gen_random_uuid(),
  pet_id        uuid not null references public.pets (id) on delete cascade,
  name          text not null,
  diagnosed_on  date,
  notes         text,
  active        boolean not null default true,
  recorded_by   uuid references public.staff (id),
  recorded_at   timestamptz not null default now()
);

create index pet_conditions_pet_idx on public.pet_conditions (pet_id) where active;

-- ── Pengaturan klinik (satu baris) ──────────────────────────────────────────

create table public.clinic_settings (
  id             integer primary key default 1 check (id = 1),
  name           text not null default 'Klinik Hewan',
  tagline        text,
  address        text,
  phone          text,
  email          text,
  timezone       text not null default 'Asia/Jakarta',
  currency       text not null default 'IDR',
  logo_path      text,
  receipt_footer text,
  tax_percent    numeric(5, 2) not null default 0 check (tax_percent >= 0 and tax_percent <= 100),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger clinic_settings_set_updated_at
  before update on public.clinic_settings
  for each row execute function app.set_updated_at();
