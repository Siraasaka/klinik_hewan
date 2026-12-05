-- 0070 — Nama tampilan item invoice
--
-- `description` tetap nama asli (farmasi/laporan). `label` adalah nama yang
-- tampil di struk & portal, boleh diubah semua staf aktif selama invoice belum
-- menerima pembayaran. Stok tetap mengikuti resep + stock_movements, bukan
-- item invoice.

alter table public.invoice_items
  add column if not exists label text
    check (label is null or char_length(label) between 2 and 160);

comment on column public.invoice_items.label is
  'Nama tampilan untuk struk/portal; description tetap nama asli untuk laporan dan farmasi.';

-- Dokter & paramedis perlu membaca invoice untuk mengganti nama tampilan.
alter policy invoices_read on public.invoices
  using ((select app.is_staff()) or client_id = (select app.current_client_id()));

alter policy invoice_items_read on public.invoice_items
  using (exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and ((select app.is_staff()) or i.client_id = (select app.current_client_id()))
  ));

alter policy payments_read on public.payments
  using (exists (
    select 1 from public.invoices i
    where i.id = payments.invoice_id
      and ((select app.is_staff()) or i.client_id = (select app.current_client_id()))
  ));

create or replace function public.rename_invoice_item(p_item_id uuid, p_label text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role    text := app.current_staff_role();
  v_item    public.invoice_items%rowtype;
  v_invoice public.invoices%rowtype;
  v_label   text := nullif(btrim(coalesce(p_label, '')), '');
begin
  if v_role is null then
    raise exception 'Hanya staf aktif yang boleh mengubah nama item invoice'
      using errcode = 'insufficient_privilege';
  end if;

  if v_label is not null and char_length(v_label) < 2 then
    raise exception 'Nama tampilan minimal 2 karakter'
      using errcode = 'check_violation';
  end if;
  if v_label is not null and char_length(v_label) > 160 then
    raise exception 'Nama tampilan maksimal 160 karakter'
      using errcode = 'check_violation';
  end if;

  select * into v_item from public.invoice_items where id = p_item_id for update;
  if not found then
    raise exception 'Item invoice tidak ditemukan'
      using errcode = 'P0002';
  end if;

  select * into v_invoice from public.invoices where id = v_item.invoice_id;
  if v_invoice.status in ('paid', 'void') or exists (
    select 1 from public.payments p
     where p.invoice_id = v_invoice.id
       and p.status in ('pending', 'confirmed')
  ) then
    raise exception 'Nama item hanya bisa diubah sebelum pembayaran pertama'
      using errcode = 'restrict_violation';
  end if;

  update public.invoice_items set label = v_label where id = p_item_id;

  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), v_role, 'invoice.item_relabel', 'invoice_items', p_item_id,
    jsonb_build_object('description', v_item.description, 'label', v_item.label),
    jsonb_build_object('description', v_item.description, 'label', v_label)
  );

  return v_item.invoice_id;
end;
$$;

revoke all on function public.rename_invoice_item(uuid, text) from public, anon;
grant execute on function public.rename_invoice_item(uuid, text) to authenticated;
