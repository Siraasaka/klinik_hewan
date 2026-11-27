-- 0027 — Grooming: direktori staf ringkas untuk memilih groomer.
--
-- Policy `staff_read_self` (0008) hanya membuka baris sendiri bagi
-- dokter/resepsionis/paramedis, sehingga resepsionis tidak bisa membaca nama
-- paramedis yang akan bertugas. View ini hanya mengekspos id, nama, dan peran
-- staf aktif — tanpa telepon/email — dan hanya berisi baris bila pemanggil
-- adalah staf aktif (app.is_staff() membaca auth.uid()).

create or replace view public.v_staff_directory as
select s.id, s.full_name, s.role
from public.staff s
where s.active
  and app.is_staff();

comment on view public.v_staff_directory is
  'Direktori staf aktif (id, nama, peran) untuk pemilihan petugas. Klien mendapat 0 baris.';

grant select on public.v_staff_directory to authenticated, service_role;

revoke insert, update, delete, truncate, references, trigger
  on public.v_staff_directory
  from anon, authenticated;
