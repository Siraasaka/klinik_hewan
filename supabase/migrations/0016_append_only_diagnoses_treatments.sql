-- 0016 — Proteksi append-only untuk diagnoses & treatments
-- Gap: diagnoses & treatments bisa dihapus/diubah lewat RLS vet/paramedic.
-- Per ADR 0004: rekam medis append-only. Diagnosis & tindakan mengikuti rekam medis induk.

-- ── Diagnoses: hanya INSERT, tidak ada UPDATE/DELETE ───────────────────────────

create or replace function app.diagnoses_append_only()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Diagnosis tidak boleh dihapus; buat rekam medis revisi baru'
      using errcode = 'restrict_violation';
  end if;

  if tg_op = 'UPDATE' then
    raise exception 'Diagnosis tidak boleh diubah; buat rekam medis revisi baru'
      using errcode = 'restrict_violation';
  end if;

  return new;
end;
$$;

create trigger diagnoses_append_only
  before update or delete on public.diagnoses
  for each row execute function app.diagnoses_append_only();

-- ── Treatments: hanya INSERT, tidak ada UPDATE/DELETE ──────────────────────────

create or replace function app.treatments_append_only()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Tindakan tidak boleh dihapus; buat rekam medis revisi baru'
      using errcode = 'restrict_violation';
  end if;

  if tg_op = 'UPDATE' then
    raise exception 'Tindakan tidak boleh diubah; buat rekam medis revisi baru'
      using errcode = 'restrict_violation';
  end if;

  return new;
end;
$$;

create trigger treatments_append_only
  before update or delete on public.treatments
  for each row execute function app.treatments_append_only();

-- ── Grant untuk tabel yang sudah ada (diagnoses, treatments) ───────────────────
-- RLS sudah aktif dari 0008. Grant ke authenticated & service_role sudah ada di 0010.
-- Migrasi ini hanya menambah trigger append-only.