-- 0045 — perbaiki SELECT staf setelah 0043/0044 memecah policy `for all`.
--
-- Policy `for all` lama juga melayani SELECT staf. Saat dipecah, SELECT hanya
-- menyisakan policy baca khusus pemilik, sehingga staf kehilangan akses baca
-- pada owners/pets/visits (INSERT ... RETURNING ikut gagal). Kembalikan jalur
-- staf ke policy baca, tanpa mengubah jalur tulis.

alter policy owners_self_read on public.owners
  using ((select app.is_staff()) or id = (select app.current_owner_id()));

alter policy pets_owner_read on public.pets
  using ((select app.is_staff()) or app.owns_pet(id));

alter policy visits_owner_read on public.visits
  using ((select app.is_staff()) or app.owns_pet(pet_id));
