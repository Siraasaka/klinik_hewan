-- 0009 — View bantu
--
-- security_invoker = true supaya RLS tabel dasar tetap berlaku.
-- Tanpa ini, view berjalan sebagai owner dan bisa membocorkan data.

create or replace view public.v_batch_remaining
with (security_invoker = true)
as
select
  b.id             as batch_id,
  b.drug_id,
  b.batch_number,
  b.expiry_date,
  b.quantity_received,
  coalesce(sum(m.quantity * app.stock_direction(m.type)), 0)::integer as remaining
from public.drug_batches b
left join public.stock_movements m on m.batch_id = b.id
group by b.id, b.drug_id, b.batch_number, b.expiry_date, b.quantity_received;

comment on view public.v_batch_remaining is
  'Stok berjalan per batch. Dihitung dari ledger, bukan disimpan.';

create or replace view public.v_drug_stock
with (security_invoker = true)
as
select
  d.id,
  d.name,
  d.form,
  d.strength,
  d.unit,
  d.min_stock,
  coalesce(sum(r.remaining) filter (where r.expiry_date >= current_date), 0)::integer as stock,
  coalesce(sum(r.remaining) filter (where r.expiry_date >= current_date), 0) <= d.min_stock as is_low
from public.drugs d
left join public.v_batch_remaining r on r.drug_id = d.id
where d.active
group by d.id, d.name, d.form, d.strength, d.unit, d.min_stock;

comment on view public.v_drug_stock is
  'Total stok per obat, hanya batch yang belum kedaluwarsa. is_low memicu peringatan.';

create or replace view public.v_expiring_batches
with (security_invoker = true)
as
select
  r.*,
  d.name as drug_name
from public.v_batch_remaining r
join public.drugs d on d.id = r.drug_id
where r.remaining > 0
  and r.expiry_date between current_date and current_date + interval '60 days';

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
  o.full_name as owner_name,
  o.phone as owner_phone,
  s.full_name as doctor_name
from public.visits v
join public.pets p on p.id = v.pet_id
join public.owners o on o.id = v.owner_id
left join public.staff s on s.id = v.doctor_id
where v.status in ('checked_in', 'triaged', 'in_exam', 'treatment', 'awaiting_payment');

create or replace view public.v_pet_vaccine_due
with (security_invoker = true)
as
select distinct on (vac.pet_id, vac.program_id)
  vac.pet_id,
  vac.program_id,
  vp.name as program_name,
  vac.administered_on,
  vac.next_due_on,
  vac.next_due_on - current_date as days_until_due
from public.vaccinations vac
join public.vaccine_programs vp on vp.id = vac.program_id
where vac.next_due_on is not null
order by vac.pet_id, vac.program_id, vac.administered_on desc;
