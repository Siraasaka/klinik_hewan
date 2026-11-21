-- 0005 — Kasir: invoice, item, pembayaran

create table public.invoices (
  id          uuid primary key default gen_random_uuid(),
  number      text not null unique,
  visit_id    uuid references public.visits (id) on delete restrict,
  owner_id    uuid not null references public.owners (id) on delete restrict,
  pet_id      uuid references public.pets (id) on delete restrict,
  status      text not null default 'draft'
                check (status in ('draft', 'issued', 'partial', 'paid', 'void')),
  subtotal    bigint not null default 0 check (subtotal >= 0),
  discount    bigint not null default 0 check (discount >= 0),
  tax         bigint not null default 0 check (tax >= 0),
  total       bigint not null default 0 check (total >= 0),
  paid_amount bigint not null default 0 check (paid_amount >= 0),
  notes       text,
  issued_at   timestamptz,
  due_at      timestamptz,
  created_by  uuid references public.staff (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint invoices_discount_within_subtotal check (discount <= subtotal),
  constraint invoices_paid_within_total check (paid_amount <= total),
  constraint invoices_total_matches check (total = subtotal - discount + tax)
);

create index invoices_owner_idx on public.invoices (owner_id, created_at desc);
create index invoices_visit_idx on public.invoices (visit_id);
create index invoices_status_idx on public.invoices (status);

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row execute function app.set_updated_at();

-- Snapshot harga: perubahan harga layanan tidak mengubah invoice lama.
create table public.invoice_items (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id) on delete cascade,
  description text not null,
  unit_price  bigint not null check (unit_price >= 0),
  quantity    integer not null default 1 check (quantity > 0),
  discount    bigint not null default 0 check (discount >= 0),
  line_total  bigint generated always as (unit_price * quantity - discount) stored,
  ref_type    text,
  ref_id      uuid,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),

  constraint invoice_items_discount_within_line check (discount <= unit_price * quantity)
);

create index invoice_items_invoice_idx on public.invoice_items (invoice_id, sort_order);

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  invoice_id      uuid not null references public.invoices (id) on delete restrict,
  amount          bigint not null check (amount > 0),
  method          text not null check (method in ('cash', 'transfer', 'qris', 'card')),
  provider        text not null default 'manual',
  provider_ref    text,
  idempotency_key text not null unique,
  status          text not null default 'pending'
                    check (status in ('pending', 'confirmed', 'failed', 'refunded')),
  paid_at         timestamptz,
  confirmed_by    uuid references public.staff (id),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index payments_invoice_idx on public.payments (invoice_id);
create index payments_status_idx on public.payments (status);

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function app.set_updated_at();

-- paid_amount dan status invoice disinkronkan dari tabel payments,
-- sehingga tidak bisa melenceng karena aplikasi lupa menghitung ulang.
create or replace function app.sync_invoice_payment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid;
  v_paid bigint;
  v_total bigint;
begin
  v_invoice_id := coalesce(new.invoice_id, old.invoice_id);

  select coalesce(sum(amount), 0)
    into v_paid
    from public.payments
   where invoice_id = v_invoice_id
     and status = 'confirmed';

  select total into v_total from public.invoices where id = v_invoice_id;

  update public.invoices
     set paid_amount = v_paid,
         status = case
                    when status = 'void' then 'void'
                    when v_paid >= v_total and v_total > 0 then 'paid'
                    when v_paid > 0 then 'partial'
                    when status = 'paid' then 'issued'
                    else status
                  end
   where id = v_invoice_id;

  return null;
end;
$$;

create trigger payments_sync_invoice
  after insert or update or delete on public.payments
  for each row execute function app.sync_invoice_payment();
