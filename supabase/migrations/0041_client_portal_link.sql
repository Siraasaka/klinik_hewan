-- 0041 — Signup klien hanya menautkan pemilik yang baru dibuat
--
-- 0014/0015 mencari owners berdasarkan nomor telepon lalu menautkan pemilik
-- lama yang belum punya akun. Nomor telepon bukan rahasia: siapa pun yang tahu
-- nomor pasien bisa mendaftar dan langsung membaca rekam medis hewan orang
-- lain. Kepemilikan nomor tidak pernah diverifikasi.
--
-- Aturan baru:
--   1. Trigger hanya menautkan owners yang dibuat oleh signup itu sendiri
--      (insert ... on conflict do nothing returning id). Nomor yang sudah ada
--      tidak pernah diklaim otomatis; audit mencatat linked=false.
--   2. Staf owner/admin menautkan akun lewat public.link_owner_portal setelah
--      memverifikasi identitas klien. RPC mencari auth.users dari email, jadi
--      aplikasi tidak perlu service role key.
--
-- Akun yang sudah tertaut sebelum migrasi ini tidak diubah; tinjau manual bila
-- perlu (lihat docs/AUDIT-KEAMANAN.md).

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
begin
  -- Hanya pendaftaran mandiri klien.
  if v_meta->>'account_type' is distinct from 'client' then
    return new;
  end if;

  -- Nomor harus sudah dinormalisasi server (62…).
  if v_phone is null or v_phone !~ '^628[0-9]{7,11}$' then
    return new;
  end if;

  -- RETURNING hanya berisi baris yang benar-benar dibuat di sini. Bila nomor
  -- sudah terdaftar (pasien lama), v_owner null dan tidak ada penautan.
  insert into public.owners (full_name, phone, email)
  values (
    coalesce(v_name, split_part(coalesce(new.email, 'klien'), '@', 1)),
    v_phone,
    new.email
  )
  on conflict (phone) do nothing
  returning id into v_owner;

  if v_owner is null then
    insert into public.audit_logs
      (actor_id, actor_role, action, entity_type, entity_id, after)
    values (
      new.id, 'client', 'client.signup', 'owners', null,
      jsonb_build_object(
        'phone', v_phone,
        'linked', false,
        'reason', 'owner_exists_requires_staff_link'
      )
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
  'Membuat owners untuk klien baru; pemilik lama hanya ditautkan oleh staf (link_owner_portal).';

-- Menautkan akun portal yang sudah mendaftar ke data pemilik. Dipanggil staf
-- owner/admin dari halaman pemilik setelah identitas diverifikasi.
create or replace function public.link_owner_portal(p_owner_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
declare
  v_actor   uuid := auth.uid();
  v_role    text;
  v_email   text := lower(trim(coalesce(p_email, '')));
  v_user_id uuid;
  v_archived timestamptz;
begin
  select s.role
    into v_role
    from public.staff s
   where s.id = v_actor
     and s.active;

  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'Hanya owner/admin yang boleh menautkan akun portal'
      using errcode = '42501';
  end if;

  if p_owner_id is null then
    raise exception 'Pemilik tidak valid' using errcode = '22023';
  end if;

  select o.archived_at
    into v_archived
    from public.owners o
   where o.id = p_owner_id;

  if not found then
    raise exception 'Pemilik tidak ditemukan' using errcode = 'P0002';
  end if;

  if v_archived is not null then
    raise exception 'Pemilik sudah diarsipkan' using errcode = '22023';
  end if;

  if v_email = '' then
    raise exception 'Email wajib diisi' using errcode = '22023';
  end if;

  select u.id
    into v_user_id
    from auth.users u
   where lower(u.email) = v_email
   limit 1;

  if v_user_id is null then
    raise exception 'Belum ada akun portal dengan email itu. Klien harus mendaftar dulu.'
      using errcode = 'P0002';
  end if;

  if exists (select 1 from public.staff s where s.id = v_user_id) then
    raise exception 'Akun staf tidak bisa dipakai sebagai akun portal klien'
      using errcode = '22023';
  end if;

  if exists (select 1 from public.owner_users ou where ou.owner_id = p_owner_id) then
    raise exception 'Pemilik ini sudah tertaut ke akun portal' using errcode = '23505';
  end if;

  if exists (select 1 from public.owner_users ou where ou.user_id = v_user_id) then
    raise exception 'Akun itu sudah tertaut ke pemilik lain' using errcode = '23505';
  end if;

  insert into public.owner_users (user_id, owner_id)
  values (v_user_id, p_owner_id);

  -- Simpan email login sebagai kontak bila pemilik belum punya email.
  update public.owners
     set email = coalesce(email, v_email)
   where id = p_owner_id;

  return v_user_id;
end;
$$;

revoke all on function public.link_owner_portal(uuid, text) from public;
grant execute on function public.link_owner_portal(uuid, text) to authenticated;
