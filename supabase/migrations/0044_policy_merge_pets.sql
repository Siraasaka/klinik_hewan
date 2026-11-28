-- 0044 — lanjutan 0043: tiga tabel data hewan yang terlewat.
-- Semantik sama: `for all` dipecah per aksi agar SELECT hanya mengevaluasi
-- satu policy (policy baca), bukan baca + tulis.

drop policy if exists pet_weights_write on public.pet_weights;
create policy pet_weights_insert on public.pet_weights for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy pet_weights_update on public.pet_weights for update to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy pet_weights_delete on public.pet_weights for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));

drop policy if exists pet_allergies_write on public.pet_allergies;
create policy pet_allergies_insert on public.pet_allergies for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy pet_allergies_update on public.pet_allergies for update to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy pet_allergies_delete on public.pet_allergies for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));

drop policy if exists pet_conditions_write on public.pet_conditions;
create policy pet_conditions_insert on public.pet_conditions for insert to authenticated with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy pet_conditions_update on public.pet_conditions for update to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic']))) with check ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
create policy pet_conditions_delete on public.pet_conditions for delete to authenticated using ((select app.has_role(array['owner', 'admin', 'vet', 'paramedic'])));
