-- 0066 — Lampiran rekam medis (keputusan D3).
-- PNG/JPEG/WebP/PDF maksimal 10 MB per file, bucket privat, baca mengikuti
-- policy medical_records. Tanpa hard delete: admin mengarsipkan baris lampiran.

create table if not exists public.medical_record_attachments (
  id                uuid primary key default gen_random_uuid(),
  medical_record_id uuid not null references public.medical_records (id) on delete restrict,
  file_name         text not null,
  mime_type         text not null,
  size_bytes        bigint not null,
  storage_path      text not null unique,
  uploaded_by       uuid not null references public.staff (id),
  archived_at       timestamptz,
  archived_by       uuid references public.staff (id),
  archive_reason    text,
  created_at        timestamptz not null default now(),
  constraint medical_record_attachments_size_check
    check (size_bytes > 0 and size_bytes <= 10485760),
  constraint medical_record_attachments_mime_check
    check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')),
  constraint medical_record_attachments_name_check
    check (char_length(btrim(file_name)) between 1 and 255),
  constraint medical_record_attachments_archive_check
    check (
      (archived_at is null and archived_by is null and archive_reason is null)
      or (archived_at is not null and archived_by is not null
          and char_length(btrim(archive_reason)) > 0)
    )
);

create index if not exists medical_record_attachments_record_idx
  on public.medical_record_attachments (medical_record_id, created_at);
create index if not exists medical_record_attachments_uploaded_by_idx
  on public.medical_record_attachments (uploaded_by);
create index if not exists medical_record_attachments_archived_by_idx
  on public.medical_record_attachments (archived_by);

alter table public.medical_record_attachments enable row level security;

-- Baca mengikuti medical_records_read: subquery ini ikut dievaluasi dengan RLS
-- medical_records, jadi peran yang tidak boleh membaca rekam medis tidak melihat
-- lampirannya.
drop policy if exists medical_record_attachments_read on public.medical_record_attachments;
create policy medical_record_attachments_read on public.medical_record_attachments
  for select to authenticated
  using (
    exists (
      select 1 from public.medical_records mr
      where mr.id = medical_record_id
    )
  );

drop policy if exists medical_record_attachments_insert on public.medical_record_attachments;
create policy medical_record_attachments_insert on public.medical_record_attachments
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.medical_records mr
      where mr.id = medical_record_id
    )
  );

-- Hanya admin yang boleh mengarsipkan. Kolom lain dikunci trigger di bawah.
drop policy if exists medical_record_attachments_archive on public.medical_record_attachments;
create policy medical_record_attachments_archive on public.medical_record_attachments
  for update to authenticated
  using ((select app.has_role(array['admin'])))
  with check ((select app.has_role(array['admin'])));

create or replace function app.medical_record_attachment_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Lampiran rekam medis tidak boleh dihapus; arsipkan saja'
      using errcode = 'restrict_violation';
  end if;

  if old.archived_at is not null then
    raise exception 'Lampiran rekam medis sudah diarsipkan dan tidak bisa diubah'
      using errcode = 'restrict_violation';
  end if;

  if new.archived_at is null then
    raise exception 'Lampiran rekam medis hanya boleh diubah untuk mengarsipkan'
      using errcode = 'restrict_violation';
  end if;

  if (to_jsonb(old) - 'archived_at' - 'archived_by' - 'archive_reason')
     is distinct from
     (to_jsonb(new) - 'archived_at' - 'archived_by' - 'archive_reason') then
    raise exception 'Hanya status arsip lampiran yang boleh diubah'
      using errcode = 'restrict_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists medical_record_attachments_guard on public.medical_record_attachments;
create trigger medical_record_attachments_guard
  before update or delete on public.medical_record_attachments
  for each row execute function app.medical_record_attachment_guard();

grant select, insert, update on public.medical_record_attachments to authenticated;
revoke all on public.medical_record_attachments from anon;
revoke delete on public.medical_record_attachments from authenticated;
revoke execute on function app.medical_record_attachment_guard() from public, anon, authenticated;

-- Bucket privat. Path: <medical_record_id>/<uuid>.<ext>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'medical-attachments',
  'medical-attachments',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists medical_attachments_read on storage.objects;
create policy medical_attachments_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'medical-attachments'
    and exists (
      select 1 from public.medical_records mr
      where mr.id::text = (storage.foldername(name))[1]
    )
  );

drop policy if exists medical_attachments_insert on storage.objects;
create policy medical_attachments_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'medical-attachments'
    and (select app.has_role(array['admin', 'vet', 'paramedic']))
    and exists (
      select 1 from public.medical_records mr
      where mr.id::text = (storage.foldername(name))[1]
    )
  );
