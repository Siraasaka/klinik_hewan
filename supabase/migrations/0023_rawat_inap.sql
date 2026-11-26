-- 0023 — superseded by the live schema from 0006; see 0024_rawat_inap_live_hardening.sql.
-- Kept as a no-op so a fresh replay does not attempt to create conflicting tables.
/*
create table public.boarding_stays (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets(id) on delete restrict,
  kennel text not null check (length(trim(kennel)) between 1 and 50),
  stay_type text not null check (stay_type in ('inpatient','boarding')),
  starts_on date not null,
  ends_on date,
  status text not null default 'active' check (status in ('active','completed','cancelled')),
  notes text,
  created_by uuid not null references public.staff(id),
  created_at timestamptz not null default now(),
  constraint boarding_stays_dates check (ends_on is null or ends_on >= starts_on)
);
create unique index boarding_active_kennel_unique on public.boarding_stays(kennel) where status = 'active';
create index boarding_stays_active_idx on public.boarding_stays(status, starts_on);

create table public.boarding_daily_notes (
  id uuid primary key default gen_random_uuid(),
  stay_id uuid not null references public.boarding_stays(id) on delete restrict,
  pet_id uuid not null references public.pets(id) on delete restrict,
  note_date date not null,
  appetite text,
  medication text,
  vitals text,
  notes text,
  recorded_by uuid not null references public.staff(id),
  created_at timestamptz not null default now()
);
create index boarding_daily_notes_stay_idx on public.boarding_daily_notes(stay_id, note_date desc);
alter table public.boarding_stays enable row level security;
alter table public.boarding_daily_notes enable row level security;
create policy boarding_stays_staff on public.boarding_stays for all to authenticated using (app.is_staff()) with check (app.is_staff());
create policy boarding_notes_staff on public.boarding_daily_notes for all to authenticated using (app.is_staff()) with check (app.is_staff());
grant select, insert, update on public.boarding_stays, public.boarding_daily_notes to authenticated;
grant usage, select on all sequences in schema public to authenticated;
create trigger boarding_notes_append_only before update or delete on public.boarding_daily_notes for each row execute function app.prevent_mutation();
*/
