-- 0001 — Helper umum
-- Fungsi dan skema bantu yang dipakai seluruh migrasi berikutnya.

create extension if not exists pgcrypto;

create schema if not exists app;

-- Menjaga kolom updated_at tetap akurat tanpa harus diingat aplikasi.
create or replace function app.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Dipasang pada tabel append-only: menolak UPDATE dan DELETE.
create or replace function app.prevent_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception
    'Tabel %.% bersifat append-only; buat baris baru, jangan ubah/hapus baris lama',
    tg_table_schema, tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

-- Rekam medis boleh "diubah" hanya untuk menandai dirinya sudah digantikan.
-- Semua kolom klinis tetap tidak bisa diubah.
create or replace function app.medical_record_guard()
returns trigger
language plpgsql
as $$
declare
  old_payload jsonb;
  new_payload jsonb;
begin
  if tg_op = 'DELETE' then
    raise exception 'Rekam medis tidak boleh dihapus; buat revisi dengan supersedes_id'
      using errcode = 'restrict_violation';
  end if;

  if old.superseded_at is not null then
    raise exception 'Rekam medis % sudah digantikan dan tidak bisa diubah lagi', old.id
      using errcode = 'restrict_violation';
  end if;

  if new.superseded_at is null then
    raise exception 'Rekam medis hanya boleh diubah untuk menandai supersede'
      using errcode = 'restrict_violation';
  end if;

  old_payload := to_jsonb(old) - 'superseded_at' - 'superseded_by';
  new_payload := to_jsonb(new) - 'superseded_at' - 'superseded_by';

  if old_payload is distinct from new_payload then
    raise exception 'Isi rekam medis tidak boleh diubah; buat baris revisi baru'
      using errcode = 'restrict_violation';
  end if;

  return new;
end;
$$;

-- Menandai baris lama sebagai superseded saat revisi dibuat.
create or replace function app.mark_superseded()
returns trigger
language plpgsql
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
