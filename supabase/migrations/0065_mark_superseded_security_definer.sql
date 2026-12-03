-- 0065 — Trigger supersede rekam medis harus security definer.
--
-- Sejak 0008 tidak ada policy UPDATE pada medical_records (append-only dijaga
-- app.medical_record_guard). `app.mark_superseded` berjalan sebagai pemanggil,
-- sehingga UPDATE-nya kena RLS dan tidak pernah menemukan baris. Akibatnya
-- semua revisi rekam medis gagal, bukan hanya oleh admin.
-- SECURITY DEFINER membuat trigger menandai baris lama tanpa membuka UPDATE
-- langsung ke klien; guard tetap membatasi perubahan hanya ke kolom supersede.

create or replace function app.mark_superseded()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.supersedes_id is null then
    return new;
  end if;

  update public.medical_records
     set superseded_at = now(),
         superseded_by = new.id
   where id = new.supersedes_id
     and superseded_at is null;

  if not found then
    raise exception 'Rekam medis % tidak ditemukan atau sudah digantikan', new.supersedes_id;
  end if;

  return new;
end;
$$;
