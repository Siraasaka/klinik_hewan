-- 0071 — Kunci invoice saat ganti nama item
--
-- Pembayaran mengunci baris invoice (`record_invoice_payment ... for update`).
-- RPC rename ikut mengunci invoice supaya pembayaran pertama tidak bisa
-- menyelip di antara cek "belum ada pembayaran" dan update label.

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

  select * into v_invoice from public.invoices where id = v_item.invoice_id for update;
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
