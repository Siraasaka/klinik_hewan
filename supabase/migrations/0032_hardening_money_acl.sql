-- 0032 — tutup jalur tulis langsung pada tabel uang + rapikan ACL & policy

-- ── 1. payments hanya boleh ditulis lewat RPC app._record_invoice_payment ────
-- Policy ALL lama memberi resepsionis izin INSERT/UPDATE/DELETE langsung lewat
-- PostgREST: nominal tak dibatasi, tanpa audit_logs, melewati validasi RPC.
drop policy if exists payments_write on public.payments;
revoke insert, update, delete on table public.payments from authenticated;
revoke insert, update, delete on table public.payments from anon;

-- ── 2. nominal tidak boleh melebihi sisa tagihan, lewat jalur apa pun ────────
create or replace function app.guard_payment_total()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_total bigint;
  v_paid  bigint;
begin
  if new.status <> 'confirmed' then
    return new;
  end if;

  select i.total into v_total from public.invoices i where i.id = new.invoice_id;
  if v_total is null then
    raise exception 'Invoice tidak ditemukan' using errcode = 'no_data_found';
  end if;

  select coalesce(sum(p.amount), 0)
    into v_paid
    from public.payments p
   where p.invoice_id = new.invoice_id
     and p.status = 'confirmed'
     and p.id <> new.id;

  if v_paid + new.amount > v_total then
    raise exception 'Nominal melebihi sisa tagihan (%)', v_total - v_paid
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists payments_guard_total on public.payments;
create trigger payments_guard_total
  before insert or update on public.payments
  for each row execute function app.guard_payment_total();

-- ── 3. TRUNCATE/REFERENCES/TRIGGER tidak pernah dibutuhkan aplikasi ──────────
-- TRUNCATE tidak tunduk pada RLS, jadi jangan biarkan anon/authenticated punya.
do $$
declare
  r record;
begin
  for r in
    select c.oid::regclass as rel
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('revoke truncate, references, trigger on table %s from anon, authenticated', r.rel);
  end loop;
end;
$$;

-- ── 4. auth_rls_initplan: evaluasi auth.uid()/has_role() sekali per query ────
alter policy audit_logs_insert on public.audit_logs
  with check (actor_id = (select auth.uid()));

alter policy audit_logs_read on public.audit_logs
  using ((select app.has_role(array['owner', 'admin'])));

alter policy medical_records_read on public.medical_records
  using ((select app.has_role(array['vet', 'paramedic'])));

alter policy medical_records_write on public.medical_records
  with check ((select app.current_staff_role()) = 'vet' and author_id = (select auth.uid()));

alter policy owner_users_read on public.owner_users
  using (user_id = (select auth.uid()) or (select app.has_role(array['owner', 'admin'])));

alter policy owner_users_manage on public.owner_users
  using ((select app.has_role(array['owner', 'admin'])))
  with check ((select app.has_role(array['owner', 'admin'])));

alter policy staff_read_self on public.staff
  using (id = (select auth.uid()) or (select app.has_role(array['owner', 'admin'])));

alter policy staff_manage on public.staff
  using ((select app.has_role(array['owner', 'admin'])))
  with check ((select app.has_role(array['owner', 'admin'])));

-- ── 5. Index untuk FK yang paling sering di-join ────────────────────────────
create index if not exists vitals_visit_idx on public.vitals (visit_id);
create index if not exists treatments_record_idx on public.treatments (medical_record_id);
create index if not exists prescriptions_visit_idx on public.prescriptions (visit_id);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id);
create index if not exists boarding_stays_visit_idx on public.boarding_stays (visit_id);
create index if not exists vaccinations_pet_idx on public.vaccinations (pet_id);
create index if not exists booking_rate_bucket_expiry_idx on public.booking_rate_limit_buckets (expires_at);
