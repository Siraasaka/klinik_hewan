-- 0014 — Pendaftaran klien mandiri (sign up)
--
-- Akun klien dibuat lewat Supabase Auth dari halaman /masuk (tab "Daftar akun
-- klien"). Saat signUp, server mengirim metadata:
--   { full_name, phone (62…), account_type: 'client' }
--
-- Trigger di auth.users membuat/menautkan baris owners + owner_users sehingga
-- akun baru langsung punya data pemilik. Akun staf (dibuat manual/dashboard)
-- tidak punya account_type='client', jadi tidak ikut dibuatkan owners.
--
-- Catatan keamanan: nomor WhatsApp belum diverifikasi OTP (M3). Karena itu
-- trigger hanya menautkan ke data lama bila belum punya email atau emailnya
-- sama dengan email pendaftaran. Kepemilikan penuh menunggu verifikasi OTP.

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

  -- Nomor harus sudah dinormalisasi server (62…). Metadata tidak valid
  -- diabaikan agar signup tidak gagal total.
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

  -- Jangan klaim data lama yang sudah tertaut atau sudah punya email lain.
  if v_linked then
    return new;
  end if;
  if v_owner_email is not null
     and lower(v_owner_email) <> lower(coalesce(new.email, '')) then
    return new;
  end if;

  insert into public.owner_users (user_id, owner_id)
  values (new.id, v_owner)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_client on auth.users;
create trigger on_auth_user_created_client
  after insert on auth.users
  for each row execute function app.handle_new_client();

comment on function app.handle_new_client() is
  'Membuat/menautkan owners untuk pendaftaran klien mandiri (account_type=client).';
