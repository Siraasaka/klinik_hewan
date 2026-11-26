-- 0022 — Slot booking: hanya permintaan pending yang mengunci
--
-- Masalah yang diperbaiki:
--   1. Indeks unik `booking_requests_slot_unique` mengunci baris berstatus
--      pending DAN confirmed. Setelah booking dikonfirmasi, barisnya tetap
--      mengunci slot selamanya — termasuk ketika kunjungan sudah selesai atau
--      dibatalkan.
--   2. View `v_public_booked_slots` (0013) menyembunyikan booking confirmed
--      yang sudah punya `visit_id`. Bila kunjungannya dibatalkan, slot tidak
--      dihitung view tetapi masih ditolak indeks → UI menawarkan slot yang
--      pasti gagal saat disimpan.
--
-- Setelah migrasi ini:
--   1. Hanya permintaan `pending` yang unik per dokter+slot (mencegah dua
--      pengunjung memesan slot yang sama sebelum dikonfirmasi).
--   2. Setelah dikonfirmasi, kunjungan yang menjaga slot lewat
--      `visits_doctor_slot_unique`; slot otomatis bebas saat kunjungan
--      selesai/dibatalkan.
--   3. View publik = kunjungan aktif + permintaan pending, konsisten dengan
--      indeks di atas.

drop index if exists public.booking_requests_slot_unique;

create unique index booking_requests_slot_unique
  on public.booking_requests (doctor_id, scheduled_at)
  where status = 'pending';

create or replace view public.v_public_booked_slots as
select v.doctor_id, v.scheduled_at, v.scheduled_end_at
from public.visits v
where v.scheduled_at is not null
  and v.status in ('booked', 'confirmed', 'checked_in', 'triaged', 'in_exam', 'treatment')
union all
select b.doctor_id, b.scheduled_at, b.scheduled_end_at
from public.booking_requests b
where b.status = 'pending';

comment on view public.v_public_booked_slots is
  'Slot terisi: kunjungan aktif + permintaan booking yang masih pending.';
