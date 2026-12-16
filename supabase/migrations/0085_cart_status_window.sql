create or replace function app.visit_has_active_invoice(p_visit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.invoices i
     where i.visit_id = p_visit_id and i.status <> 'void'
  );
$$;

grant execute on function app.visit_has_active_invoice(uuid) to authenticated;

drop policy if exists visit_cart_items_insert on public.visit_cart_items;
create policy visit_cart_items_insert on public.visit_cart_items
  for insert with check (
    (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.visits v
       where v.id = visit_id
         and v.status in ('checked_in', 'triaged', 'in_exam', 'treatment', 'awaiting_payment')
    )
    and not (select app.visit_has_active_invoice(visit_id))
  );

drop policy if exists visit_cart_items_update on public.visit_cart_items;
create policy visit_cart_items_update on public.visit_cart_items
  for update using (
    (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.visits v
       where v.id = visit_id
         and v.status in ('checked_in', 'triaged', 'in_exam', 'treatment', 'awaiting_payment')
    )
    and not (select app.visit_has_active_invoice(visit_id))
  )
  with check (
    (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.visits v
       where v.id = visit_id
         and v.status in ('checked_in', 'triaged', 'in_exam', 'treatment', 'awaiting_payment')
    )
    and not (select app.visit_has_active_invoice(visit_id))
  );

drop policy if exists visit_cart_items_delete on public.visit_cart_items;
create policy visit_cart_items_delete on public.visit_cart_items
  for delete using (
    (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.visits v
       where v.id = visit_id
         and v.status in ('checked_in', 'triaged', 'in_exam', 'treatment', 'awaiting_payment')
    )
    and not (select app.visit_has_active_invoice(visit_id))
  );
