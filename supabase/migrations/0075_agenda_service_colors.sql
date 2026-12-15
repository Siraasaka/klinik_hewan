-- 0075 — Beranda agenda (gaya Krelos) + warna per kategori layanan
--
-- `service_colors`: { "<kategori>": "#rrggbb" }, diatur admin di Pengaturan.
-- Kategori yang tidak diisi memakai warna bawaan di src/lib/domain/agenda.ts.

alter table public.clinic_settings
  add column if not exists service_colors jsonb not null default '{}'::jsonb;

-- Semua kunjungan per tanggal WIB untuk kalender mingguan beranda.
-- Tanggal = tanggal antrean (walk-in/check-in), kalau belum ada pakai jadwal booking.
-- ponytail: filter pakai ekspresi tanpa indeks; tambah indeks ekspresi kalau kunjungan > ~100 ribu.
create or replace view public.v_agenda
with (security_invoker = true)
as
select
  v.id,
  v.status,
  v.priority,
  coalesce(v.queue_date, (v.scheduled_at at time zone 'Asia/Jakarta')::date) as agenda_date,
  coalesce(v.scheduled_at, v.checked_in_at, v.created_at) as agenda_at,
  p.name       as pet_name,
  p.species,
  c.full_name  as client_name,
  s.full_name  as doctor_name,
  sv.name      as service_name,
  sv.category  as service_category,
  exists (
    select 1 from public.boarding_stays b
    where b.status = 'active'
      and b.kind = 'inap'
      and (b.visit_id = v.id or (b.visit_id is null and b.pet_id = v.pet_id))
  ) as inpatient
from public.visits v
join public.pets p on p.id = v.pet_id
join public.clients c on c.id = v.client_id
left join public.staff s on s.id = v.doctor_id
left join public.services sv on sv.id = v.service_id
where v.status not in ('cancelled', 'rescheduled', 'no_show');

comment on view public.v_agenda is
  'Kunjungan per tanggal WIB untuk kalender beranda staf; bendera = rawat inap aktif.';

grant select on public.v_agenda to authenticated, service_role;
