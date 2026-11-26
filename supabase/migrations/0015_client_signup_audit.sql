-- 0015 — Audit pendaftaran klien mandiri
--
-- Melengkapi trigger 0014. Setiap signup klien yang valid menulis audit_logs
-- (pembuatan data pemilik + pemberian akses portal). Signup yang tidak
-- menautkan pemilik tetap dicatat beserta alasannya, supaya percobaan klaim
-- nomor yang sudah terpakai bisa ditelusuri.

create or replace function app.handle_new_client()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_meta  jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_phone text  := nullif(trim(v_meta->>'phone'), '');
  v_name  text  := nullif(trim(v_meta->>'full_name'), '');
  v_owner uuid;
  v_owner_email text;
  v_linked boolean;
begin
  -- Hanya pendaftaran mandiri klien.
  if v_meta->>'account_type' is distinct from 'client' then
    return new;
  end if;

  -- Nomor harus sudah dinormalisasi server (62…).
  if v_phone is null or v_phone !~ '^628[0-9]{7,11}$' then
    return new;
  end if;

  insert into public.owners (full_name, phone, email)
  values (
    coalesce(v_name, split_part(coalesce(new.email, 'klien'), '@', 1)),
    v_phone,
    new.email
  )
  on conflict (phone) do nothing;

  select o.id, o.email
    into v_owner, v_owner_email
    from public.owners o
   where o.phone = v_phone;

  if v_owner is null then
    return new;
  end if;

  select exists (
    select 1 from public.owner_users ou where ou.owner_id = v_owner
  ) into v_linked;

  if v_linked then
    insert into public.audit_logs
      (actor_id, actor_role, action, entity_type, entity_id, after)
    values (
      new.id, 'client', 'client.signup', 'owners', v_owner::text,
      jsonb_build_object('phone', v_phone, 'linked', false,
                         'reason', 'owner_already_linked')
    );
    return new;
  end if;

  -- Jangan klaim data lama yang sudah punya email berbeda (OTP menyusul di M3).
  if v_owner_email is not null
     and lower(v_owner_email) <> lower(coalesce(new.email, '')) then
    insert into public.audit_logs
      (actor_id, actor_role, action, entity_type, entity_id, after)
    values (
      new.id, 'client', 'client.signup', 'owners', v_owner::text,
      jsonb_build_object('phone', v_phone, 'linked', false,
                         'reason', 'email_mismatch')
    );
    return new;
  end if;

  insert into public.owner_users (user_id, owner_id)
  values (new.id, v_owner)
  on conflict (user_id) do nothing;

  insert into public.audit_logs
    (actor_id, actor_role, action, entity_type, entity_id, after)
  values (
    new.id, 'client', 'client.signup', 'owners', v_owner::text,
    jsonb_build_object('phone', v_phone, 'linked', true)
  );

  return new;
end;
$$;

comment on function app.handle_new_client() is
  'Membuat/menautkan owners + audit untuk pendaftaran klien mandiri (account_type=client).';
