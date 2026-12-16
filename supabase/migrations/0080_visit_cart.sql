-- 0080 — Keranjang pasien di halaman kunjungan
--
-- Dokter/paramedis menambah tindakan, obat, vaksin, atau item manual selama
-- kunjungan. Keranjang BUKAN invoice: isinya disalin menjadi `invoice_items`
-- saat kasir membuat invoice (0081) lalu dihapus. Stok tidak berubah di sini;
-- obat tetap lewat resep + dispense (0070), bukan item invoice.

create table public.visit_cart_items (
  id          uuid primary key default gen_random_uuid(),
  visit_id    uuid not null references public.visits (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 2 and 160),
  label       text check (label is null or char_length(label) between 2 and 160),
  unit_price  bigint not null default 0 check (unit_price >= 0),
  quantity    integer not null default 1 check (quantity between 1 and 999),
  ref_type    text not null default 'manual'
    check (ref_type in ('service', 'treatment', 'drug', 'vaccine', 'product', 'manual')),
  ref_id      uuid,
  sort_order  integer not null default 0,
  created_by  uuid references public.staff (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.visit_cart_items is
  'Keranjang pasien selama kunjungan; disalin ke invoice_items saat invoice dibuat.';

create index visit_cart_items_visit_idx on public.visit_cart_items (visit_id, sort_order);

create trigger visit_cart_items_set_updated_at
  before update on public.visit_cart_items
  for each row execute function app.set_updated_at();

alter table public.visit_cart_items enable row level security;

create policy visit_cart_items_read on public.visit_cart_items
  for select using ((select app.is_staff()));

-- Isi keranjang hanya saat kunjungan masih ditangani; setelah invoice dibuat
-- (awaiting_payment ke atas) item baru harus lewat kasir.
create policy visit_cart_items_insert on public.visit_cart_items
  for insert with check (
    (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.visits v
       where v.id = visit_id and v.status in ('triaged', 'in_exam', 'treatment')
    )
  );

create policy visit_cart_items_update on public.visit_cart_items
  for update using (
    (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.visits v
       where v.id = visit_id and v.status in ('triaged', 'in_exam', 'treatment')
    )
  )
  with check (
    (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.visits v
       where v.id = visit_id and v.status in ('triaged', 'in_exam', 'treatment')
    )
  );

create policy visit_cart_items_delete on public.visit_cart_items
  for delete using (
    (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.visits v
       where v.id = visit_id and v.status in ('triaged', 'in_exam', 'treatment')
    )
  );
