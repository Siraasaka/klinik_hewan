-- 0055 — Rapikan sisa setelah 0054 + saran Supabase Advisor.

-- 1. Pesan error fungsi masih menyebut "owner/admin" dan "Pemilik".
do $$
declare r record;
begin
  for r in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'app') and p.prosrc ~ '(owner/admin|[Pp]emilik)'
  loop
    execute replace(replace(replace(pg_get_functiondef(r.oid),
      'owner/admin', 'admin'), 'Pemilik', 'Klien'), 'pemilik', 'klien');
  end loop;
end $$;

-- 2. Advisor "extension_in_public": pg_trgm pindah ke schema extensions.
-- Indeks trigram merujuk operator class lewat OID, jadi tetap jalan.
alter extension pg_trgm set schema extensions;

-- 3. Yang sengaja dibiarkan, dicatat supaya tidak "dibenahi" tanpa sengaja.
comment on table public.booking_rate_limit_buckets is
  'Sengaja tanpa policy: hanya diakses fungsi SECURITY DEFINER check_booking_rate_limit.';
comment on view public.v_public_doctors is
  'Sengaja SECURITY DEFINER: anon hanya melihat kolom publik, tabel staff tetap tertutup RLS.';
comment on view public.v_public_schedule is
  'Sengaja SECURITY DEFINER: jadwal praktik untuk halaman booking publik.';
comment on view public.v_public_time_off is
  'Sengaja SECURITY DEFINER: jam libur untuk halaman booking publik (tanpa alasan cuti).';
comment on view public.v_public_booked_slots is
  'Sengaja SECURITY DEFINER: slot terisi tanpa data pasien.';
comment on view public.v_staff_directory is
  'Sengaja SECURITY DEFINER: nama & peran pegawai untuk staf lain.';
comment on view public.v_public_clinic is
  'Sengaja SECURITY DEFINER: profil klinik untuk landing (tanpa pajak/pengaturan internal).';
