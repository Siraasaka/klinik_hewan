-- 0057 — Fase 4 antrean: kategori layanan + referensi kunjungan grooming.
--
-- * grooming_bookings.visit_id: modul grooming menyimpan kunjungan asal saat
--   baris antrean dipindah. (vaccinations & boarding_stays sudah punya kolom
--   serupa sejak 0006.)
-- * v_visit_queue: tambah pet_id, service_id, service_name, service_category
--   agar antrean bisa menampilkan badge kategori dan menawarkan pindah modul.
-- * Alasan penutupan tidak butuh kolom baru: visits.cancellation_reason sudah
--   ada sejak 0003 (dipakai dengan teks "Dipindahkan ke modul ...").
-- Tabel sudah ada → RLS dan GRANT tidak berubah; view memakai
-- security_invoker sehingga policy kunjungan tetap berlaku.

alter table public.grooming_bookings
  add column if not exists visit_id uuid references public.visits (id) on delete set null;

create index if not exists grooming_bookings_visit_idx
  on public.grooming_bookings (visit_id);

create or replace view public.v_visit_queue
with (security_invoker = true)
as
select
  v.id,
  v.queue_number,
  v.queue_date,
  v.status,
  v.priority,
  v.chief_complaint,
  v.checked_in_at,
  p.name  as pet_name,
  p.species,
  c.full_name as client_name,
  c.phone      as client_phone,
  s.full_name  as doctor_name,
  v.pet_id,
  v.service_id,
  sv.name     as service_name,
  sv.category as service_category
from public.visits v
join public.pets p on p.id = v.pet_id
join public.clients c on c.id = v.client_id
left join public.staff s on s.id = v.doctor_id
left join public.services sv on sv.id = v.service_id
where v.status in ('checked_in', 'triaged', 'in_exam', 'treatment', 'awaiting_payment');

comment on view public.v_visit_queue is
  'Antrean aktif hari ini, termasuk layanan (nama/kategori) untuk badge dan
   alur pindah modul layanan non-klinis.';
