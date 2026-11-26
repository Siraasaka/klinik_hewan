-- 0013 — Antrean: check-in, nomor antrean, triase, jalur darurat
--
-- Tabel visits & vitals sudah ada (0003). Migrasi ini hanya:
--
--   1. Perbaiki v_public_booked_slots supaya kunjungan dari booking tidak
--      dihitung dua kali. Saat konfirmasi, booking diubah status 'confirmed'
--      dan dibuatkan baris visits (source 'public', status 'confirmed').
--      Kedua baris menggambarkan SATU slot, jadi view hanya menghitung
--      kunjungan (visit_id sudah menunjukkan kunjungan yang ada).
--
--   2. Tabel baru tidak ditambahkan. Aloksi nomor antrean dilakukan di
--      aplikasi (src/lib/db/queue.ts) dengan retry pada unique
--      (queue_date, queue_number) — lihat komentar di sana.

-- ── View slot terisi (perbaikan dobel hitung) ────────────────────────────────

create or replace view public.v_public_booked_slots as
select v.doctor_id, v.scheduled_at, v.scheduled_end_at
from public.visits v
where v.scheduled_at is not null
  and v.status in ('booked', 'confirmed', 'checked_in', 'triaged', 'in_exam', 'treatment')
union all
select b.doctor_id, b.scheduled_at, b.scheduled_end_at
from public.booking_requests b
where b.status in ('pending', 'confirmed')
  and b.visit_id is null;

comment on view public.v_public_booked_slots is
  'Slot yang sudah terisi: kunjungan aktif + permintaan booking yang belum
   ditautkan ke kunjungan (pending/confirmed tanpa visit_id).';

-- ── View kunjungan terkonfirmasi ─────────────────────────────────────────────
-- Dipakai halaman /admin/antrean untuk check-in pasien yang sudah booking.
-- security_invoker agar RLS tabel dasar tetap berlaku (staf semua peran).

create or replace view public.v_confirmed_visits
with (security_invoker = true)
as
select
  v.id,
  v.scheduled_at,
  v.chief_complaint,
  v.priority,
  v.pet_id,
  v.owner_id,
  p.name        as pet_name,
  p.species,
  o.full_name   as owner_name,
  o.phone       as owner_phone,
  s.full_name   as doctor_name
from public.visits v
join public.pets p on p.id = v.pet_id
join public.owners o on o.id = v.owner_id
left join public.staff s on s.id = v.doctor_id
where v.status = 'confirmed';

comment on view public.v_confirmed_visits is
  'Kunjungan berstatus confirmed yang menunggu check-in di antrean.';

grant select on public.v_confirmed_visits to authenticated, service_role;
revoke insert, update, delete, truncate, references, trigger
  on public.v_confirmed_visits from anon, authenticated;