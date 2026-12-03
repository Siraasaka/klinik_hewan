-- 0062 — Rekam medis: catatan perubahan per versi + arsip (soft delete).
-- (Live mencatatnya sebagai `0061_medical_record_amend_archive`; lihat docs/MIGRASI-LIVE.md.)
-- Ubah = baris versi baru (supersedes_id) dengan change_note wajib dari aplikasi.
-- Arsip = tandai archived_* pada versi terbaru; data tidak pernah dihapus.

alter table public.medical_records
  add column if not exists change_note    text,
  add column if not exists archived_at    timestamptz,
  add column if not exists archived_by    uuid references public.staff (id),
  add column if not exists archive_reason text;

create index if not exists medical_records_archived_by_idx
  on public.medical_records (archived_by);

-- Guard: isi klinis tetap tidak bisa diubah; hanya kolom supersede & arsip.
create or replace function app.medical_record_guard()
returns trigger
language plpgsql
as $$
declare
  old_payload jsonb;
  new_payload jsonb;
begin
  if tg_op = 'DELETE' then
    raise exception 'Rekam medis tidak boleh dihapus; arsipkan saja'
      using errcode = 'restrict_violation';
  end if;

  old_payload := to_jsonb(old) - 'superseded_at' - 'superseded_by'
                 - 'archived_at' - 'archived_by' - 'archive_reason';
  new_payload := to_jsonb(new) - 'superseded_at' - 'superseded_by'
                 - 'archived_at' - 'archived_by' - 'archive_reason';

  if old_payload is distinct from new_payload then
    raise exception 'Isi rekam medis tidak boleh diubah; buat versi baru'
      using errcode = 'restrict_violation';
  end if;

  if old.superseded_at is not null
     and (new.superseded_at is distinct from old.superseded_at
          or new.superseded_by is distinct from old.superseded_by) then
    raise exception 'Rekam medis % sudah digantikan', old.id
      using errcode = 'restrict_violation';
  end if;

  return new;
end;
$$;

-- Arsip & pulihkan: hanya admin, hanya versi terbaru.
create or replace function public.archive_medical_record(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.has_role(array['admin']) then
    raise exception 'Hanya admin yang boleh mengarsipkan rekam medis';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'Alasan wajib diisi';
  end if;

  update public.medical_records
     set archived_at = now(), archived_by = auth.uid(), archive_reason = btrim(p_reason)
   where id = p_id and superseded_at is null and archived_at is null;

  if not found then
    raise exception 'Rekam medis tidak ditemukan atau sudah diarsipkan';
  end if;
end;
$$;

create or replace function public.restore_medical_record(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.has_role(array['admin']) then
    raise exception 'Hanya admin yang boleh memulihkan rekam medis';
  end if;

  update public.medical_records
     set archived_at = null, archived_by = null, archive_reason = null
   where id = p_id and archived_at is not null;

  if not found then
    raise exception 'Rekam medis tidak ditemukan di arsip';
  end if;
end;
$$;

revoke all on function public.archive_medical_record(uuid, text) from public, anon;
revoke all on function public.restore_medical_record(uuid) from public, anon;
grant execute on function public.archive_medical_record(uuid, text) to authenticated;
grant execute on function public.restore_medical_record(uuid) to authenticated;
