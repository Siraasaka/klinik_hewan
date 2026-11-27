-- 0026 — rawat inap: kunci riwayat & konsistensi peran.
--
-- 1. Riwayat hunian tidak boleh dihapus dari Data API. Kepulangan adalah
--    perubahan status, bukan DELETE (sejalan dengan aturan append-only).
-- 2. TRUNCATE/REFERENCES/TRIGGER tidak dipakai aplikasi; cabut dari anon dan
--    authenticated agar tidak menjadi jalur pintas di luar RLS.
-- 3. Catatan harian bisa memuat obat/tanda vital, jadi hanya staf klinis yang
--    boleh menulis — sama dengan guard di Server Action.

revoke delete, truncate on public.boarding_stays from authenticated;
revoke truncate on public.boarding_logs from authenticated;

revoke truncate, references, trigger
  on public.boarding_stays, public.boarding_logs, public.kennels
  from anon, authenticated;

drop policy if exists boarding_logs_insert on public.boarding_logs;
create policy boarding_logs_insert on public.boarding_logs
  for insert to authenticated
  with check (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));
