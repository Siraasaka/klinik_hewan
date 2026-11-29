-- Portal klien: pemilik boleh menambah hewan untuk dirinya sendiri.
-- Staf tetap seperti 0043. Pola (select …) dipertahankan (0046).
drop policy if exists pets_insert on public.pets;
create policy pets_insert on public.pets for insert to authenticated
  with check (
    (select app.has_role(array['owner', 'admin', 'receptionist', 'vet', 'paramedic']))
    or owner_id = (select app.current_owner_id())
  );
