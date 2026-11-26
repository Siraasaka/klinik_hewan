-- 0012 — Booking publik + ketersediaan slot dokter
--
-- Jadwal dokter sudah ada sejak 0003: doctor_schedules adalah template mingguan
-- (hari, jam, durasi slot) dan staff_time_off memblokir jam libur. Migrasi ini
-- menambah:
--
--   1. booking_requests — permintaan booking dari halaman publik /booking.
--      Pengunjung tidak login, jadi tabel ini terpisah dari visits (ADR 0005).
--      Resepsionis menautkannya ke visits saat konfirmasi.
--   2. Pelindung dobel — satu dokter pada satu waktu hanya boleh terisi sekali.
--   3. View baca terbatas untuk halaman publik, tanpa membocorkan data staf.
--
-- Halaman publik hanya boleh MENAMBAH permintaan berstatus pending. Tidak ada
-- policy SELECT untuk anon, sehingga daftar permintaan tidak bisa dibaca ulang
-- tanpa login (datanya memuat nama dan nomor telepon pemilik).

-- ── Permintaan booking publik ───────────────────────────────────────────────

create table public.booking_requests (
  id               uuid primary key default gen_random_uuid(),
  reference        text not null unique,
  doctor_id        uuid not null references public.staff (id),
  service_id       uuid references public.services (id),
  scheduled_at     timestamptz not null,
  scheduled_end_at timestamptz not null,
  pet_name         text not null,
  species          text not null check (species in ('kucing', 'anjing', 'kelinci', 'burung', 'lainnya')),
  owner_name       text not null,
  phone            text not null,
  complaint        text,
  status           text not null default 'pending'
                     check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  visit_id         uuid references public.visits (id),
  decision_note    text,
  decided_by       uuid references public.staff (id),
  decided_at       timestamptz,
  created_at       timestamptz not null default now(),
  constraint booking_requests_period check (scheduled_end_at > scheduled_at)
);

create index booking_requests_schedule_idx
  on public.booking_requests (scheduled_at desc);

-- Satu slot yang masih menunggu atau sudah dikonfirmasi hanya boleh dipakai satu
-- kali. Setelah kunjungan dibuat, slotnya juga dijaga indeks visits di bawah.
create unique index booking_requests_slot_unique
  on public.booking_requests (doctor_id, scheduled_at)
  where status in ('pending', 'confirmed');

-- Kunjungan aktif pada slot yang sama juga tidak boleh dobel. Status di luar
-- daftar (cancelled, no_show, completed, …) melepas slotnya kembali.
create unique index visits_doctor_slot_unique
  on public.visits (doctor_id, scheduled_at)
  where doctor_id is not null
    and scheduled_at is not null
    and status in ('booked', 'confirmed', 'checked_in', 'triaged', 'in_exam', 'treatment');

-- ── RLS ──────────────────────────────────────────────────────────────────────
-- Tabel dibuat setelah 0008, jadi RLS harus diaktifkan di sini.

alter table public.booking_requests enable row level security;

create policy booking_requests_staff_read on public.booking_requests
  for select to authenticated
  using (app.is_staff());

create policy booking_requests_insert on public.booking_requests
  for insert to authenticated
  with check (app.has_role(array['owner', 'admin', 'receptionist']));

create policy booking_requests_decide on public.booking_requests
  for update to authenticated
  using (app.has_role(array['owner', 'admin', 'receptionist']))
  with check (app.has_role(array['owner', 'admin', 'receptionist']));

-- Sengaja tanpa policy DELETE: permintaan yang sudah diputuskan tetap tercatat.

create policy booking_requests_public_insert on public.booking_requests
  for insert to anon
  with check (status = 'pending' and visit_id is null and decided_by is null);

-- ── View baca terbatas ───────────────────────────────────────────────────────
-- View dijalankan sebagai pemiliknya (tanpa security_invoker) sehingga hanya
-- kolom terpilih yang terekspos. Halaman publik tidak perlu membaca public.staff
-- (memuat telepon staf) maupun alasan cuti di staff_time_off.

create or replace view public.v_public_doctors as
select s.id, s.full_name, s.title
from public.staff s
where s.active and s.role = 'vet';

comment on view public.v_public_doctors is
  'Dokter hewan aktif: hanya id, nama, dan gelar. Aman untuk halaman publik.';

create or replace view public.v_public_schedule as
select ds.id, ds.staff_id, ds.weekday, ds.start_time, ds.end_time, ds.slot_minutes
from public.doctor_schedules ds
join public.staff s on s.id = ds.staff_id
where ds.active and s.active and s.role = 'vet';

comment on view public.v_public_schedule is
  'Jadwal mingguan aktif milik dokter hewan yang masih aktif.';

create or replace view public.v_public_time_off as
select st.staff_id, st.starts_at, st.ends_at
from public.staff_time_off st
where st.ends_at > now();

comment on view public.v_public_time_off is
  'Cuti/izin mendatang tanpa alasan — dipakai untuk menghitung slot kosong.';

create or replace view public.v_public_booked_slots as
select v.doctor_id, v.scheduled_at, v.scheduled_end_at
from public.visits v
where v.scheduled_at is not null
  and v.status in ('booked', 'confirmed', 'checked_in', 'triaged', 'in_exam', 'treatment')
union all
select b.doctor_id, b.scheduled_at, b.scheduled_end_at
from public.booking_requests b
where b.status in ('pending', 'confirmed');

comment on view public.v_public_booked_slots is
  'Slot yang sudah terisi: kunjungan aktif + permintaan booking tertunda/terkonfirmasi.';

-- ── GRANT ────────────────────────────────────────────────────────────────────
-- Project Supabase baru tidak memberi GRANT otomatis (lihat 0010). Anon hanya
-- menerima insert pada booking_requests dan select pada view terbatas.

grant select, insert, update, delete on table public.booking_requests
  to authenticated, service_role;
grant insert on table public.booking_requests to anon;

grant select on public.v_public_doctors,
                public.v_public_schedule,
                public.v_public_time_off,
                public.v_public_booked_slots
  to anon, authenticated, service_role;

revoke insert, update, delete, truncate, references, trigger
  on public.v_public_doctors,
     public.v_public_schedule,
     public.v_public_time_off,
     public.v_public_booked_slots
  from anon, authenticated;
