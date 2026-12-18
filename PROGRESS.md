# PROGRESS

Memori antar sesi. Update di akhir setiap fase, sebelum sesi ditutup.

**Legenda:** `[ ]` belum · `[~]` sedang jalan · `[x]` selesai & terverifikasi
`[!]` butuh kredensial / tindakan pengguna

---

## M0 — Fondasi & Kontrak

- [x] **0.1** ADR 0001–0008 di `docs/adr/`
- [x] **0.2** Scaffold: Next.js 16.4.6, TS, Tailwind v4, App Router, `src/`
- [x] **0.3** Migrasi skema inti + `seed.sql` — diterapkan ke Supabase live
- [x] **0.4** RLS + helper peran + policy per tabel + audit log
- [x] **0.5** Design system (Poppins/Inter, token), shadcn/ui, app shell admin + portal
- [x] **0.6** Kontrak provider, mock/open-wa/manual/QRIS, outbox + retry, test
- [x] **0.7** Catatan referensi OpenVPM → `docs/reference/openvpm-notes.md`
- [x] **Gate M0** login 5 peran + pesan mock tercatat di `notification_logs`

### Database live

- Project ref: `qbohhnodbckqmftepkqw` (`https://qbohhnodbckqmftepkqw.supabase.co`)
- 84 migrasi file terpasang (0001 … 0087); entri MCP terakhir
  `0087_invoice_creator_roles`, sebelumnya `0086_patient_directory_email`,
  `0085_cart_status_window`, `0084_drug_sell_price`, `0083_client_email_nullable`,
  `0082_fix_cart_invoice`.
- Data live setelah audit keamanan 28 Nov 2026: `staff=4`, `owners=2`
  (Budi Santoso + satu baris uji `test`), `owner_users=1`, `pets=2`,
  `booking_requests=0`, `notification_outbox=0`, `visits=1` (kunjungan uji Luna
  yang dibatalkan), `audit_logs=8` (riwayat sebelum audit).
- `NEXT_PUBLIC_SUPABASE_URL` + anon key ada di `.env.local` (gitignored).

Hasil verifikasi (21 Nov 2026):

| Cek | Hasil |
|---|---|
| Login 6 akun seed | semua berhasil (`Klinik123!`) |
| RLS staf | owner/admin lihat 5 staf; dokter/resepsi/paramedis hanya dirinya |
| RLS klien | 0 baris `staff`, 1 baris `owners` (miliknya), 1 tautan `owner_users` |
| `GET /admin` tanpa cookie | 307 → `/masuk?next=/admin` |
| `GET /admin` dengan cookie owner | 200, nama "drh. Ayu Prameswari", tanpa badge demo |
| Menu per peran | resepsionis: ada Kasir, tanpa Pengaturan & Rekam medis |
| Outbox → log | baris outbox dibuat (owner/resepsi), 1 `notification_logs` status `sent` |

### Catatan teknis

- Next.js **16.4.6** → `middleware` diganti **`proxy.ts`**; `cacheComponents` aktif.
  Route yang butuh sesi memakai `export const instant = false`.
- Tailwind v4: token di `src/app/globals.css` (`@theme inline`).
- `shadcn init` menimpa token brand; sudah dipulihkan. Jangan jalankan init ulang
  tanpa membackup `globals.css`.
- **Project Supabase baru tidak memberi GRANT otomatis** ke `anon`/`authenticated`/
  `service_role`. Tanpa `0010_grants.sql`, login sukses tapi setiap query ditolak
  `permission denied for table ...`. RLS tetap jadi gerbang utama.
- Seed lama gagal login dengan `Database error querying schema` karena kolom
  `confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change`
  bernilai NULL. GoTrue memindainya sebagai string — seed sekarang mengisi `''`.
- `apply_migration` MCP memakai timestamp per detik. Dua panggilan dalam detik yang
  sama → `duplicate key ... schema_migrations_pkey`. Beri jeda ~1,3 detik.
- Mengirim SQL panjang ke MCP: jalankan static file server lokal
  (`node -e` di port 3999 menyajikan folder `supabase/`), lalu `fetch` di dalam
  Code Mode dan teruskan ke `apply_migration` — SQL tidak perlu ditempel ke chat.
- `notification_outbox` sengaja **tanpa policy UPDATE**: hanya worker (`service_role`)
  yang boleh mengubah status. Staf hanya insert + read.
- Tidak ada Docker/psql lokal → migrasi divalidasi parser (`npm run validate:sql`),
  lalu diterapkan ke Supabase lewat MCP.
- `/admin/<section>` tak dikenal mengembalikan UI 404 dengan status 200
  (keterbatasan streaming). Tidak berdampak untuk halaman internal.
- `@types/node` dipin `^22` (vitest 5 menolak `^20`); `vitest.config.mts`.

## M1 — Slice Kunjungan Utuh

- [x] CRUD pemilik & hewan, kartu alergi
- [x] Booking + slot dokter + link publik
- [x] Check-in, nomor antrean, triase, jalur darurat
- [x] SOAP + vital + peringatan alergi
- [x] Resep: draft → approve dosis dokter → final (tanpa hitung saran; tanpa potong stok)
- [x] Potong stok FIFO + UI dispense resep
- [x] Kasir: invoice, pembayaran, struk 58/80/A5
- [x] E2E Playwright satu pasien booking → struk 58/80/A5 (1 passed; happy path UI penuh)

### M1.1 — CRUD pasien (selesai 23 Nov 2026)

- Halaman `/admin/pasien` (cari + tambah pemilik) dan `/admin/pasien/[id]`
  (data pemilik, hewan, alergi, kondisi kronis, peringatan alergi berat).
- Migrasi `0011_patient_directory.sql`: `pg_trgm` + 3 indeks GIN,
  view `v_patient_directory` (`security_invoker = true`), grant SELECT saja.
- `src/lib/domain/patient.ts` (zod, normalisasi telepon, ownership check),
  `src/lib/db/patients.ts` (satu-satunya akses DB), `src/lib/auth/audit.ts`.
- Server Actions di `src/app/admin/pasien/actions.ts`: guard peran di server,
  validasi zod, audit `owner.create`, `pet.create`, `pet.update`,
  `pet_allergy.create`, `pet_condition.create`.
- Verifikasi: `npm run check` hijau (73 test), `npm run build` sukses;
  RLS klien hanya melihat 2 hewan sendiri, staf 3 hewan; resepsi boleh insert
  owner, dokter ditolak `42501`, resepsi ditolak saat insert alergi.
- Alur form nyata: validasi telepon gagal → 200 tanpa insert; owner → pet →
  update pet → alergi berat → kondisi kronis semuanya 303 + audit tercatat.
- Catatan: `revalidatePath` pada jalur error Server Action menghindari invariant
  cookie Next 16 dev; `connection()` di layout/halaman admin menghindari
  peringatan `Date.now()` saat prerender.
- Audit log verifikasi bersifat append-only; entri uji tetap ada meski data uji
  sudah dibersihkan.

### M1.2 — Booking, slot dokter & link publik (selesai 23 Nov 2026)

- Migrasi `0012_booking.sql`: tabel `booking_requests` (status pending → confirmed
  → ditautkan ke `visits`), RLS + 4 policy + GRANT, satu indeks unik parsial
  `booking_requests_slot_unique` (pending/confirmed) dan `visits_doctor_slot_unique`
  (kunjungan aktif), serta 4 view publik: `v_public_doctors`, `v_public_schedule`,
  `v_public_time_off`, `v_public_booked_slots`.
- Slot tidak disimpan. `src/lib/domain/scheduling.ts` menghitung slot dari template
  mingguan dikurangi jam libur dan slot terisi; WIB dipakai sebagai offset tetap
  (`+07:00`) tanpa `Intl`/DST. Slot hari ini yang sudah lewat (tenggang 30 menit)
  ditutup oleh `blockPastSlots` — dipakai halaman dan divalidasi ulang di aksi.
  Helper form: `wibInputToIso`, `isoToWibInput`, `wibRange`, `addDays`,
  `timeOffSchema`.
- `src/lib/db/scheduling.ts` (jadwal & cuti staf), `src/lib/db/bookings.ts`
  (insert anon + daftar/keputusan staf), `src/lib/db/public-booking.ts`
  (view publik + layanan). `src/lib/supabase/public.ts` = client anon tanpa cookie
  agar klien yang kebetulan login tetap dianggap anon oleh policy insert.
- `/admin/jadwal` (semua staf boleh lihat; owner/admin mengubah jadwal & cuti,
  resepsionis memutuskan booking) dan `/booking` publik tanpa akun: pilih tanggal
  (jendela 60 hari), pilih slot, isi data hewan → nomor rujukan `BK-YYYYMMDD-XXXXXX`.
- Aksi sensitif menulis audit: `schedule.create`, `schedule.toggle`,
  `time_off.create`, `time_off.delete`, `booking.decide`.

Verifikasi (23 Nov 2026):

| Cek | Hasil |
|---|---|
| `npm run check` | hijau, 105 test (7 test baru: helper WIB, jam libur, slot lewat) |
| `npm run build` | sukses; `/booking` dan `/admin/jadwal` dinamis (ƒ) |
| Anon insert pending | diterima (policy `booking_requests_public_insert`) |
| Anon select | ditolak `42501 permission denied for table booking_requests` |
| Anon insert status ≠ pending | ditolak RLS `new row violates row-level security policy` |
| Dua booking slot sama | `23505 duplicate key ... booking_requests_slot_unique` |
| Admin insert jadwal | diterima; resepsionis ditolak `42501` |
| Resepsionis konfirmasi booking | 1 baris `confirmed` |
| `GET /booking` tanpa login (22.3x WIB) | 200, semua slot hari ini ditutup ("Tidak ada slot kosong") |
| `GET /booking?tanggal=2026-11-24` | 200, 14 slot Selasa |
| `GET /booking?...&jam=09:30` | form booking tampil dengan slot terpilih |
| `GET /booking?...&jam=10:15` | peringatan "tidak ada pada jadwal" |
| `GET /admin/jadwal` tanpa cookie | 307 → `/masuk?next=/admin/jadwal` |

Catatan: empat view publik sengaja bersifat *security definer* (hanya kolom
terpilih) supaya anon tidak perlu GRANT ke `staff`/`visits`. Supabase Advisor
menandainya `security_definer_view` — diterima sadar, karena alternatifnya memberi
anon akses tabel dasar yang jauh lebih luas.

### M1.3 — Check-in, nomor antrean, triase & jalur darurat (selesai 24 Nov 2026)

- Celah M1.2 ditutup: konfirmasi booking membuat baris `visits` (`source 'public'`,
  status `confirmed`, `doctor_id` + `scheduled_at` dari booking) lalu mengisi
  `booking_requests.visit_id`. Pemilik/hewan dicocokkan dari nomor telepon + nama,
  dibuat baru bila belum ada. `v_public_booked_slots` diperbaiki agar booking yang
  sudah punya `visit_id` tidak dihitung dua kali.
- Domain murni `src/lib/domain/queue.ts` (+ test): `sortQueue` (priority dulu, lalu
  nomor), `PRIORITY_TRIGGERS` / `requiresPriority` / `assertPriorityRequired`
  (kejang, sesak, perdarahan wajib `priority = true`), `triageSchema` dengan rentang
  sesuai CHECK `vitals` (suhu 20–50, HR/RR 1–999, berat 0,01–200, BCS 1–9,
  CRT 0,1–5, nyeri 0–4), serta `requiredRoles` / `availableTransitions` untuk tombol
  per peran (server tetap memvalidasi ulang lewat state machine).
- Alokasi nomor antrean: INSERT + retry pada SQLSTATE `23505`, bukan fungsi SQL
  security definer. Alasannya ditulis di `createWalkInVisit`: indeks unik
  `visits_queue_unique (queue_date, queue_number)` sudah menjamin keunikan, polanya
  sama dengan booking, dan tidak perlu GRANT execute tambahan. Reset harian otomatis
  lewat `queue_date`.
- `src/lib/db/queue.ts` (baca `v_visit_queue`, walk-in, check-in booking, nomor
  antrean, simpan vital, ubah status) + perluasan `src/lib/db/{bookings,patients}.ts`.
  View baru `v_confirmed_visits` (`security_invoker`) untuk daftar booking siap
  check-in.
- `/admin/antrean` nyata (entri `antrean` dihapus dari placeholder `[section]`):
  papan jalur darurat terpisah + antrean reguler, form walk-in, check-in dari
  booking terkonfirmasi, form triase (tanda vital + prioritas), dan tombol hanya
  untuk transisi legal. Peran: resepsionis check-in & panggil; dokter/paramedis
  triase & periksa; owner/admin semua. Audit `visit.create`, `visit.check_in`,
  `visit.transition`, `vitals.record`.
- Migrasi `0013_visit_queue.sql` — tanpa tabel baru.

Verifikasi (24 Nov 2026):

| Cek | Hasil |
|---|---|
| `npm run check` | hijau, 117 test (12 test baru: urutan, trigger darurat, triase, transisi per peran) |
| `npm run build` | sukses; `/admin/antrean` dinamis (ƒ) |
| `npm run validate:sql` | 14/14 file valid |
| Migrasi `visit_queue` | diterapkan via MCP; anon tanpa akses view, authenticated SELECT `v_confirmed_visits` |
| RLS staf | resepsionis insert `visits` + baca `v_visit_queue`; dokter insert `vitals`; rollback tanpa sisa baris |
| Indeks unik | `visits_queue_unique`, `visits_doctor_slot_unique`, `booking_requests_slot_unique` ada |
| `GET /admin/antrean` tanpa cookie | 307 → `/masuk?next=%2Fadmin%2Fantrean` |
| E2E browser (Playwright) | login resepsi → check-in walk-in → "Pasien masuk antrean."; login dokter → triase → "Triase disimpan."; tanpa error konsol |
| Audit alur E2E | `visit.create` (receptionist), `vitals.record` + `visit.transition` (vet) tercatat |

Catatan: data kunjungan/vital uji E2E dihapus setelah verifikasi; audit tetap
tersimpan (append-only). `playwright` ditambahkan sebagai devDependency untuk
verifikasi browser nyata dan persiapan E2E di milestone berikutnya.

Perbaikan login (24 Nov 2026): satu halaman `/masuk` kini mengarahkan staf ke
`/admin` dan klien ke `/portal` lewat `landingPath()` (dipakai server page +
Server Action `resolveLanding`). Proxy tidak lagi memaksa user login dari
`/masuk` ke `/admin`, dan layout admin mengirim akun non-staf ke `/portal`.
Sebelumnya akun klien yang membuka `/admin` terlempar bolak-balik
`/admin ↔ /masuk` (307 tanpa henti) sampai time out. Diverifikasi browser:
klien → `/portal` (termasuk `?next=/admin`), staf → `/admin`.

### M1.3b — Auth klien: logout, satu pintu masuk, daftar mandiri (selesai 25 Nov 2026)

- Landing publik kini hanya punya satu pintu auth di header ("Masuk" → `/masuk`):
  tombol "Portal klien" dan tombol hero "Masuk dashboard" dihapus.
- Logout klien nyata: form `signOut` di header `/portal` (selalu terlihat, juga di
  layar kecil) dan kartu "Sesi" di `/portal/akun`. Sebelumnya akun klien tidak
  punya jalan keluar dari portal.
- `/masuk` memakai tab "Masuk" / "Daftar akun klien". Tab daftar mengirim
  `signUpAction` (Server Action): zod nama (2–120), telepon dinormalisasi ke `62…`
  lewat `normalizePhone` + `isValidPhone`, email di-lowercase, kata sandi 8–72.
  Metadata Supabase: `{ full_name, phone, account_type: "client" }`.
- Kata sandi punya tombol mata (`PasswordInput`, `aria-label` + `aria-pressed`)
  untuk menampilkan/menyembunyikan, dipakai di form masuk dan daftar.
- Bila Supabase langsung memberi sesi (konfirmasi email mati) → redirect `/portal`;
  bila konfirmasi email aktif → pesan "Akun dibuat. Cek email…". Pesan error
  dipetakan ke bahasa Indonesia: email sudah terdaftar, batas kirim email,
  pendaftaran dinonaktifkan, email tidak valid.
- Migrasi `0014_client_signup.sql`: trigger `on_auth_user_created_client`
  (`after insert on auth.users`) memanggil `app.handle_new_client()` security
  definer. Hanya metadata `account_type='client'` dengan nomor `^628…` yang
  diproses; `owners` dibuat dengan `on conflict (phone) do nothing`, lalu
  `owner_users` ditautkan hanya bila pemilik belum tertaut dan email lama kosong
  atau sama. Tanpa tabel baru → tidak perlu RLS/GRANT tambahan. Login klien tetap
  memakai email + password; WhatsApp hanya untuk notifikasi.
- Migrasi `0015_client_signup_audit.sql` memperluas trigger yang sama: setiap
  signup klien valid menulis `audit_logs` (`client.signup`,
  `actor_role='client'`), termasuk percobaan yang tidak menautkan pemilik
  (`after.reason = owner_already_linked` / `email_mismatch`).

Verifikasi (25 Nov 2026):

| Cek | Hasil |
|---|---|
| `npm run check` | hijau, 117 test |
| `npm run build` | sukses; `/`, `/portal`, `/masuk` ter-render |
| `npm run validate:sql` | 16/16 file valid |
| Migrasi `client_signup` + `client_signup_audit` | diterapkan via MCP |
| Trigger signup klien (rollback) | 1 `owners` + 1 `owner_users` + audit `client.signup` (linked true) |
| Trigger signup non-klien (rollback) | 0 `owners`; tanpa sisa baris |
| Trigger nomor sudah tertaut (rollback) | audit `client.signup` dengan `linked=false`, `reason=owner_already_linked` |
| Landing | tautan "Portal klien" = 0, tautan "Masuk" = 1 |
| Eye toggle | `type=password` → `type=text` |
| Login klien → logout | `/portal` → klik "Keluar" → `/masuk` |
| Pesan error daftar | tampil "Batas pengiriman email tercapai…" |
| Konsol browser | tanpa error |

Catatan penting: **signup live belum bisa diuji sampai sukses** karena project
Supabase memakai konfirmasi email + SMTP bawaan yang kena `email rate limit
exceeded`. Agar klien baru bisa daftar lalu langsung masuk portal: matikan
**Authentication → Providers → Email → Confirm email** (atau
**Authentication → Settings**) di dashboard Supabase, atau pasang SMTP sendiri.
Selama konfirmasi email aktif, alur yang benar adalah daftar → cek email →
klik tautan → masuk. GoTrue juga menolak domain `.test` untuk signUp baru
(baris seed tidak terpengaruh) — gunakan domain nyata saat menguji.

### M1.4 — SOAP + diagnosis/tindakan + peringatan alergi (selesai 25 Nov 2026)

- Halaman `/admin/medis` nyata: daftar antrean hari ini → pilih kunjungan → form SOAP.
- Domain `src/lib/domain/medical-record.ts` (+ test): zod SOAP/diagnosis/tindakan,
  validasi peran (hanya dokter menulis SOAP & diagnosis; dokter & paramedis tindakan),
  validasi status kunjungan, helper alergi berat, deteksi konflik alergen pada teks tindakan,
  logika supersede append-only.
- DB layer `src/lib/db/medical-records.ts`: CRUD medical_records, diagnoses, treatments,
  baca alergi aktif hewan, baca ringkasan kunjungan.
- Server Actions `src/app/admin/medis/actions.ts`: `createMedicalRecordAction` (append-only
  dengan `supersedes_id`), `createDiagnosisAction` (hanya dokter), `createTreatmentAction`
  (dokter & paramedis, wajib konfirmasi bila teks menyebut alergen aktif).
  Agregasi data halaman dilakukan langsung di server component, bukan sebagai Server Action.
- UI `src/app/admin/medis/page.tsx` + `forms.tsx`: halaman hanya untuk dokter/paramedis
  (peran lain melihat notice), daftar antrean, banner alergi berat, form SOAP
  (subjektif/objektif/asesmen/rencana/follow-up), accordion diagnosis & tindakan,
  checkbox konfirmasi alergi pada form tindakan, riwayat revisi dengan penanda
  "Digantikan"/"Dasar revisi", nama hewan asli dari tabel `pets`.
- Audit: `medical_record.create`, `medical_record.supersede`, `diagnosis.create`, `treatment.create`
  (termasuk `allergy_conflicts` + `allergy_confirmed`).
- Migrasi `0016_append_only_diagnoses_treatments.sql`: trigger append-only pada `diagnoses`
  & `treatments` (menolak UPDATE/DELETE), mengikuti prinsip rekam medis.
- RLS: `medical_records` baca vet/paramedis, insert vet; `diagnoses` baca vet/paramedis, tulis vet;
  `treatments` baca/tulis vet/paramedis. Sudah terpasang sejak 0008 + 0010.
  Menu "Rekam medis" dibatasi ke vet/paramedis agar tidak jadi dead-end.
- Test domain: 39 test (validasi SOAP, diagnosis, tindakan, peran, status kunjungan,
  alergi, konflik alergen, supersede, jalur gagal non-dokter, revisi tanpa baris lama).

Verifikasi (25 Nov 2026):

| Cek | Hasil |
|---|---|
| `npm run check` | hijau, 156 test, 17/17 file SQL valid |
| `npm run build` | sukses; `/admin/medis` dinamis |
| Migrasi `0016_append_only_diagnoses_treatments` | diterapkan via MCP |
| RLS (uji transaksi + `set local role authenticated`) | vet insert MR/diagnosis/tindakan ✅; paramedis baca MR + insert tindakan ✅, insert diagnosis ditolak `42501` ✅; resepsionis baca MR 0 baris, insert tindakan ditolak `42501` ✅ |
| Trigger append-only | UPDATE/DELETE diagnosis, tindakan, dan edit/delete SOAP ditolak `23001` ✅ |
| Audit log | 4 aksi sensitif baru tercatat |

Catatan: alur resep + approval dosis dikerjakan di M1.5 (lihat bawah); konflik alergi
baru menutup tindakan, belum resep/obat.

### M1.5 — Resep & approval dosis (selesai 26 Nov 2026)

- Halaman `/admin/medis`: kartu resep (draft → item → approve dosis → finalkan).
  Dokter menulis; paramedis hanya membaca (sesuai requirement & RLS).
- Domain `src/lib/domain/prescription.ts`: `prescriptionItemDraftSchema` /
  `prescriptionItemFinalSchema`, `assertPrescriptionTransition`, `assertAllItemsApproved`,
  `assertPrescriptionNotEmpty`, `formatPrescriptionItem` (+ test jalur gagal).
- DB `src/lib/db/prescriptions.ts` (prescriptions, items, drugs, get item tunggal);
  Server Actions di `src/app/admin/medis/actions.ts` (guard vet, audit `before`/`after`).
- Migrasi `0017_append_only_prescriptions.sql`: DELETE resep/item ditolak; kolom klinis
  immutable; transisi status dibatasi (`draft→final/cancelled`, `final→dispensed/cancelled`);
  item hanya boleh ditambah saat resep draft; dosis hanya bisa disetujui **sekali**.
- Keputusan: master obat tidak punya kolom dosis mg/kg, jadi sistem **tidak menghitung
  saran dosis** (konsentrasi mg/ml tidak boleh dipakai sebagai mg/kg). Dokter mengisi
  `approved_dose_mg` eksplisit; UI tidak lagi mem-prefill dosis.
- Verifikasi: `npm run check` hijau (202 test), 18/18 file SQL valid; `0017` diterapkan
  via MCP. Uji trigger dalam transaksi + rollback: approve kedua ditolak, delete item/resep
  ditolak, `final→draft` ditolak, insert item ke resep final ditolak.
- Sisa: potong stok FIFO saat dispense + UI dispense, peringatan alergi pada pemilihan obat.

### M1.6 — Dispense resep, potong stok FIFO & peringatan alergi obat (selesai 26 Nov 2026)

- Tombol **Serahkan Obat** muncul di kartu resep berstatus `final` untuk dokter &
  paramedis. Server Action `dispensePrescriptionAction` (guard peran, validasi
  transisi, panggil RPC, audit `prescription.dispense`) — bukan update status biasa.
- Migrasi `0018_dispense_prescription.sql`:
  - Fungsi `public.dispense_prescription(uuid)` security definer. Peran dibaca dari
    sesi (`auth.uid()`), bukan argumen: hanya dokter/paramedis **aktif**.
  - Hanya resep `final`. Stok dipotong **FIFO** dari batch dengan `expiry_date`
    terdekat yang belum kedaluwarsa, lewat `stock_movements`
    (`type='out'`, `ref_type='prescription'`, `ref_id=prescription_id`).
  - Pemotongan + update `status='dispensed'` + `dispensed_at/by` berjalan dalam
    satu transaksi; stok kurang → seluruh dispense dibatalkan.
  - Indeks `stock_movements_ref_idx (ref_type, ref_id)`.
- Trigger `prescriptions_append_only` diperluas: status `dispensed` wajib punya
  `dispensed_at`/`dispensed_by`, wajib ada jejak `stock_movements` untuk resep itu,
  dan pelakunya harus dokter/paramedis aktif. Kolom dispense hanya boleh diisi saat
  transisi `final → dispensed`. Invariant 0017 (delete, dosis sekali approve, item
  hanya saat draft, transisi sah) tetap berlaku.
- Domain `src/lib/domain/prescription.ts`: `assertCanDispense`,
  `assertPrescriptionDispensable`, `findDrugAllergyConflicts` (+ test jalur gagal).
- Form item resep: peringatan alergi **langsung saat memilih obat** (cocokkan
  nama/generic), checkbox konfirmasi wajib, dan server menolak bila belum
  dikonfirmasi. Teks lama yang menyebut sistem menghitung saran dosis dihapus.
- Policy RLS `prescriptions_write` tetap dokter-only; dispense paramedis hanya lewat
  RPC security definer yang memvalidasi peran + ledger.

Verifikasi (26 Nov 2026):

| Cek | Hasil |
|---|---|
| `npm run check` | hijau, 217 test, 19/19 file SQL valid |
| `npm run build` | sukses; `/admin/medis` dinamis |
| Migrasi `0018_dispense_prescription` | diterapkan via MCP; fungsi + indeks + trigger ada |
| FIFO (paramedis, rollback) | batch expiry terdekat dipotong 5, batch berikutnya 7; status `dispensed`; 2 baris ledger `ref_type=prescription` |
| Dispense kedua (rollback) | ditolak `23514` "Hanya resep berstatus final…" |
| Stok kurang (rollback) | `23514` "Stok … kurang 2 unit"; status tetap `final`, 0 ledger, stok batch utuh |
| Batch kedaluwarsa | tidak dipakai (batch valid 3 + expired 10, permintaan 5 tetap gagal) |
| Resepsionis memanggil RPC (rollback) | ditolak `42501`; status tetap `final`, 0 ledger |
| Update langsung `final → dispensed` (vet, rollback) | ditolak `23514` tanpa jejak `stock_movements` |
| Ubah `dispensed_at` tanpa transisi (rollback) | ditolak `23001` |
| Regresi invariant 0017 | final→draft, delete resep, item ke resep final, approve dosis kedua, ubah identitas semuanya ditolak |
| Dispense oleh dokter (rollback) | sukses, `dispensed_by` = dokter, 1 baris ledger |

### M1.7 — Kasir: invoice, pembayaran, struk 58/80/A5 (selesai 26 Nov 2026)

- Halaman `/admin/kasir` nyata (placeholder `kasir` dihapus dari `[section]`):
  ringkasan tagihan hari ini, kunjungan siap ditagih, invoice per tanggal, dan
  daftar tagihan belum lunas. Rincian di `/admin/kasir/[id]`, struk di
  `/admin/kasir/[id]/struk?format=58|80|a5`.
- Migrasi `0019_kasir.sql`:
  - `create_invoice_from_visit(uuid)` security definer: hanya owner/admin/
    resepsionis aktif; satu invoice aktif per kunjungan (indeks unik parsial
    `invoices_visit_active_unique`); nomor `INV-YYYYMMDD-NNNN` dari
    `invoice_number_seq`.
  - Invoice menarik **layanan** (harga `service_prices` yang berlaku hari ini),
    **tindakan** (item 0 karena `treatments` belum punya tarif), dan **obat** dari
    resep `dispensed` (snapshot `drug_batches.unit_cost` batch terakhir).
  - `record_invoice_payment(uuid, bigint, text, text, text)` security definer:
    nominal > 0 dan ≤ sisa, metode `cash/transfer/qris/card` (UI hanya 3 metode
    pertama), insert `payments` confirmed, lalu satu transaksi dengan perubahan
    status invoice + kunjungan.
  - Trigger `sync_invoice_items`: subtotal/total invoice selalu mengikuti item.
  - Trigger `guard_invoice_items`: item terkunci setelah ada pembayaran / invoice
    paid/void.
  - Trigger `guard_invoice_paid`: `paid_amount` hanya boleh berasal dari
    `payments`; status `paid` wajib punya pembayaran confirmed yang menutup total;
    total invoice lunas/void tidak bisa diubah.
  - Trigger `guard_visit_paid`: kunjungan tidak bisa `paid` tanpa invoice lunas.
    Pembayaran lunas pada kunjungan `awaiting_payment` otomatis memindahkannya ke
    `paid`. Ini **menutup celah “paid tanpa payments”**.
  - View `v_invoice_summary` (`security_invoker`) + grant SELECT authenticated.
- Domain `src/lib/domain/billing.ts` (+ 23 test): schema pembayaran/item, sisa
  tagihan, guard bayar/edit, label status & metode, format struk. Semua nominal
  lewat `money.ts`/`bigint`.
- DB layer `src/lib/db/billing.ts` (satu-satunya akses DB kasir), Server Actions
  `src/app/admin/kasir/actions.ts` (audit `invoice.create`, `invoice.item_add`,
  `invoice.item_update`, `invoice.item_remove`, `payment.create`), form/UI
  `forms.tsx`, halaman daftar/detail/struk.
- Struk 58 mm / 80 mm / A5 memakai `@page` dinamis; sidebar/topbar admin
  disembunyikan saat print (`print:hidden`), struk tetap memakai layout admin
  sehingga guard sesi/peran sama.
- Guard ramah di `/admin/antrean`: transisi ke `paid` menolak bila invoice belum
  lunas dan mengarahkan ke Kasir (DB tetap menolak walau UI dilewati).
- Keputusan: tindakan masuk invoice dengan harga 0 dan bisa diisi kasir sebelum
  pembayaran; obat memakai harga beli batch terakhir karena master obat belum punya
  harga jual; invoice total 0 boleh dibuat, tetapi pembayaran baru mungkin setelah
  item diberi harga.

Verifikasi (26 Nov 2026):

| Cek | Hasil |
|---|---|
| `npm run check` | hijau, 240 test, 20/20 file SQL valid |
| `npm run build` | sukses; `/admin/kasir`, `/admin/kasir/[id]`, `/admin/kasir/[id]/struk` ter-render |
| Migrasi `0019_kasir` | diterapkan via MCP; 2 RPC, 4 trigger, indeks unik, sequence, view terverifikasi |
| Happy path (resepsionis, rollback) | invoice `INV-20261126-0001`; item layanan 90.000 + tindakan 0; bayar 90.000 → invoice `paid`, kunjungan `paid` |
| Edit/tambah/hapus item (rollback) | harga tindakan 50.000 × 2 + layanan 90.000 = 190.000; item manual 25.000 sempat menambah total lalu kembali 190.000 setelah dihapus |
| Overpayment | ditolak `23514` “Nominal melebihi sisa tagihan (90000)” |
| Update langsung invoice → `paid` | ditolak `23514` “Invoice tidak bisa paid tanpa pembayaran…” |
| Kunjungan `paid` tanpa invoice | ditolak `23514` “Kunjungan tidak bisa ditandai paid tanpa invoice yang lunas” |
| Invoice kedua untuk kunjungan sama | ditolak `23505` “sudah punya invoice aktif” |
| Dokter memanggil RPC invoice | ditolak `42501` |
| RLS dokter | 0 baris `invoices` + 0 baris `v_invoice_summary`; insert `payments` ditolak `42501` |
| Owner buat invoice + bayar transfer | sukses; invoice `paid`, kunjungan `paid` |
| Resepsionis baca invoice + view | 1 baris masing-masing |
| Sisa data uji | 0 invoice/payment; `invoice_number_seq` direset ke 1 |

Sisa: E2E Playwright booking → struk, void/refund lewat UI, diskon/pajak di UI,
QRIS dinamis/webhook (M3), laporan pendapatan (M4).

### M1.8 — E2E booking → struk (26 Nov 2026)

- `playwright.config.ts` + `tests/e2e/visit-to-receipt.spec.ts` menguji alur UI penuh:
  booking publik → konfirmasi → check-in → triase → SOAP → resep → approve dosis
  → dispense → invoice → bayar → struk 58/80/A5.
- Migrasi `0021_fix_invoice_batch_order.sql` memperbaiki pembuatan invoice FIFO
  yang sebelumnya memakai kolom `drug_batches.created_at` yang tidak ada.
- Migrasi `0022_slot_booking_pending.sql` membuat hanya booking `pending` yang
  mengunci indeks booking; slot confirmed dijaga oleh kunjungan aktif sehingga
  slot bebas setelah kunjungan selesai/dibatalkan.
- Kolom `drugs.concentration_mg_per_ml` ditambahkan di `0020_inventori.sql` agar
  halaman medis dan kalkulator dosis dapat memuat daftar obat.
- Verifikasi: `npm run test:e2e` hijau; jejak rekam medis/resep/ledger/invoice
  E2E tetap tersimpan sebagai riwayat append-only. Kunjungan stale Milo yang
  tertinggal dari percobaan gagal dibatalkan lewat UI dan tercatat di audit.

### Dokumentasi alur (25 Nov 2026)

- `docs/ALUR-APLIKASI.md`: peta 20 area (aktor, auth, booking, jadwal, pasien,
  antrean, siklus kunjungan, portal, rekam medis, farmasi, kasir, outbox,
  vaksinasi/boarding/grooming, RLS/audit, kasus gagal, state machine).
- Status dibedakan ✅ berfungsi · 🟡 sebagian/demo · 📦 skema/domain saja ·
  🧭 placeholder. Gap yang dicatat antara lain: `stock_movements` tidak punya
  tipe `adjustment`, login/logout belum diaudit, dan konfirmasi booking bukan
  transaksi tunggal (visit bisa tertinggal bila update booking gagal). Gap
  “kunjungan bisa ditandai `paid` tanpa invoice/payment” sudah ditutup di M1.7
  lewat trigger DB + alur Kasir.

## M2 — Operasional Lengkap

- [x] M2.1 Inventori (batch, expired, min stock, ledger adjustment)
  - Halaman `/admin/farmasi`: stok per obat, batch, expiry, stok minimum,
    penerimaan, penyesuaian, dan pergerakan terbaru.
  - Domain murni `src/lib/domain/inventory.ts` + 19 test; DB adapter
    `src/lib/db/inventory.ts`; Server Actions dengan guard, validasi zod,
    RPC, revalidasi, dan audit stok.
  - Migrasi `0020_inventori.sql` + `0021_fix_invoice_batch_order.sql` +
    `0022_slot_booking_pending.sql` diterapkan ke Supabase live.
  - E2E `tests/e2e/farmasi.spec.ts` hijau: akses dokter, penolakan resepsionis,
    terima 1 unit + kompensasi adjustment 1 unit (net stok tetap), dan audit.
  - Verifikasi RPC/trigger stok dan RLS: transaksi rollback menghasilkan sisa
    batch benar, alasan kosong/overdraw ditolak, ledger append-only, dan
    resepsionis mendapat 0 baris serta tidak dapat insert stok.

- [ ] Inventori lanjutan: laporan nilai stok dan rekonsiliasi supplier
- [x] Vaksinasi (pencatatan, riwayat, jatuh tempo)
  - `/admin/vaksinasi` memakai tabel existing `vaccine_programs`/`vaccinations`, audit `vaccination.create`, dan trigger booster database.
  - Kartu vaksin A4 siap cetak melalui browser (`/admin/vaksinasi/[petId]/kartu`); koreksi append-only dan pengingat masih ditunda.
- [x] Kartu vaksin (format A4 print-to-PDF melalui browser)
- [x] Rawat inap & penitipan + catatan harian — `/admin/rawat-inap` memakai `boarding_stays` + `boarding_logs` (schema live `0006_ops.sql`, disinkronkan `0024_rawat_inap_live_hardening.sql`, dikunci `0026_rawat_inap_hardening.sql`): catat hunian, catatan harian per jenis (makan/obat/tanda vital), dan pulangkan. Unique kandang aktif, riwayat tanpa DELETE/TRUNCATE, log append-only, dan resepsionis tidak bisa menulis catatan klinis. Domain `src/lib/domain/boarding.ts` + 8 test; E2E jalur tulis (buat hunian → catatan → pulang) di `tests/e2e/rawat-inap.spec.ts`.
- [x] Hardening Supabase advisor (27 Nov 2026): `0025_security_advisor_hardening.sql` diterapkan live; `webhook_events` kini service-role-only dan fungsi app yang dilaporkan memiliki `search_path` eksplisit. E2E Chromium `/admin/rawat-inap` lulus (login dokter, heading/form/riwayat tampil). Advisor tersisa: 4 view publik security-definer (dipertahankan karena kontrak booking anonim), 5 RPC security-definer executable authenticated (perlu audit per-role sebelum revoke), pg_trgm di public, dan leaked-password protection (pengaturan dashboard).
- [x] Grooming — `/admin/grooming` memakai `grooming_bookings`: jadwal hewan/layanan,
  tarif layanan aktif, status `booked → in_progress → done` atau batal/tidak datang,
  audit `grooming.create` dan `grooming.status`, serta guard server sesuai RLS.
  Domain `src/lib/domain/grooming.ts` + 8 test dan E2E jalur tulis di
  `tests/e2e/grooming.spec.ts` lulus. Migrasi live `0027_grooming_staff_directory`.
- [x] Worker open-wa live + consumer `notification_outbox`
  - Migrasi `0028_operasional_billing_worker.sql` memindahkan implementation RPC
    privileged ke schema `app`; endpoint `public` menjadi `SECURITY INVOKER`.
    Claim/complete/fail outbox hanya executable `service_role`; helper transaksi
    internal di schema `app` tetap diberi execute minimal untuk dipanggil wrapper
    invoker, tetapi tidak diekspos sebagai RPC public.
  - `scripts/notification-worker.mjs` mengklaim batch, memanggil adapter worker
    OpenWA, mencatat log, retry backoff, dan dead-letter. Tidak ada pengiriman
    WhatsApp inline dari Server Action.
- [x] Otomasi H-1/H+1/H+3/booster/stok/piutang
  - `public.enqueue_daily_notifications(date)` idempotent via `idempotency_key`;
    `scripts/automation-daily.mjs` menjadi entrypoint cron/service-role.
  - H-1 janji, follow-up H+1/H+3, booster H-1, stok minimum, dan piutang lama
    semuanya masuk `notification_outbox`.
- [x] Boarding → Kasir
  - Rawat inap/penitipan dapat ditautkan ke `visit_id`; invoice menghitung tarif
    harian sebagai jumlah hari (minimum 1) dan menyimpan item `boarding_stay`.
  - Migrasi live `0028_operasional_billing_worker`, ACL cleanup `0029_rpc_acl_cleanup`,
    dan koreksi tanggal otomasi WIB `0030_automation_wib_dates` terpasang.

Verifikasi 27 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run typecheck` | hijau |
| `npm run lint` | hijau |
| `npm run test` | hijau, 278 test / 18 file |
| `npm run validate:sql` | hijau, 32/32 file valid |
| Migrasi live 0028 | berhasil diterapkan |
| Migrasi live 0030 | berhasil diterapkan; otomasi memakai tanggal Asia/Jakarta |
| RPC ACL | endpoint aplikasi `SECURITY INVOKER`; worker/otomasi hanya service-role |
| Enqueue harian rollback | berhasil, tidak meninggalkan data uji |
| Advisor security | 5 view public security-definer, pg_trgm public, leaked-password protection tersisa; advisor RPC authenticated sudah hilang |

## M3 — Portal Klien & Pembayaran

- [x] Login email + password (WhatsApp hanya notifikasi; OTP WhatsApp tidak dipakai)
- [x] Beranda hewan, riwayat kunjungan, dan kartu vaksin read-only
- [x] Tagihan read-only: `/portal/tagihan` membaca `v_invoice_summary` (RLS per pemilik)
- [x] Audit + E2E portal klien (27 Nov 2026)
  - `tests/e2e/portal.spec.ts`: login `klien@klinik.test` → beranda, riwayat,
    kartu vaksin, tagihan; hewan milik pemilik lain ditolak lewat URL langsung
    (RLS → 404); klien yang membuka `/admin` dipulangkan ke `/portal`.
  - Bug ditemukan & diperbaiki: `getVaccinationCard` memilih `owners(name)`
    padahal kolomnya `full_name` → kartu vaksin 500 untuk klien maupun staf.
    Perbaikan yang sama menutup `/admin/vaksinasi/[petId]/kartu`.
  - Beranda memilih kunjungan berikutnya terdekat (bukan yang terjadwal paling
    akhir); label "Vaksin berikutnya" tidak lagi menyiratkan jatuh tempo.
  - Tagihan memakai label status Indonesia + `formatRupiah`.
- [x] QRIS statis di portal + verifikasi kasir (27 Nov 2026): detail
  `/portal/tagihan/[invoiceId]` menampilkan item, total/terbayar/sisa, QRIS statis
  opsional, nominal persis, dan instruksi verifikasi kasir. Tanpa QRIS terkonfigurasi
  portal mengarahkan bayar di kasir. Status hanya berubah lewat `record_invoice_payment`.
  Gateway dinamis/webhook ditunda.
- [ ] DP/cicilan dan rekonsiliasi otomatis (setelah QRIS statis terbukti)

Verifikasi 27 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau, 278 test / 18 file, 31/31 file SQL valid |
| `npm run test:e2e` | 6/6 lulus (farmasi, grooming, portal, rawat inap, vaksinasi, booking → struk) |
| Portal klien | beranda, riwayat, kartu vaksin (kosong), tagihan terbuka tampil |
| IDOR kartu vaksin | hewan pemilik lain → 404, bukan data |
| Guard peran | klien membuka `/admin` → `/portal` |
| Migrasi | tidak ada migrasi baru di slice ini |

Verifikasi slice QRIS:

| Cek | Hasil |
|---|---|
| `npm run typecheck` | hijau |
| `npm run test -- --run` | hijau, 278 test / 18 file |
| QRIS tanpa `QRIS_IMAGE_URL` | fallback bayar di kasir, tidak 500 |

## UI/UX — audit & perbaikan tampilan (branch `ui/audit-aren`)

- [x] Audit + perbaikan UI landing, booking, login, portal klien, dan semua halaman admin
  (27 Nov 2026). Hanya tampilan, tanpa migrasi atau perubahan logika server.
  Rincian: `UI-AUDIT-AREN.md`.
- [!] Alamat klinik di `src/lib/clinic-info.ts` masih contoh; ganti sebelum rilis.
  (Dikoreksi M4.28: alamat kini dari Pengaturan; nilai di kode hanya cadangan.)
- [x] Pengaturan klinik (alamat, Maps, WA, sosmed) dari admin — selesai, DB-backed.
  (Dikoreksi M4.28: klaim lama "butuh tabel baru" sudah tidak berlaku.)
- [x] Beranda admin memakai data asli sejak M4.5.
- [x] Booking portal tersambung ke akun klien sejak M4.27 (D5).

Verifikasi 27 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau, 278 test / 18 file, 31/31 file SQL valid, 0 error lint |
| Tampilan 960px + HP 390px | tanpa scroll samping di semua halaman yang diubah |
| `npm run test:e2e` | belum dijalankan ulang; `farmasi.spec.ts` disesuaikan (judul `level: 1`) |

## UI/UX — revisi tampilan (branch `ui/revisi-aren`)

Lanjutan audit `ui/audit-aren`, basis `feat/m2-operasional` @ `c03f59b`.
Hanya UI; tanpa migrasi atau perubahan database. Commit `36b3ecc`, catatan
`UI-REVISI-AREN.md` + `AUDIT-UI-AREN.md` (commit `25cb958`).

- [x] Landing: kartu layanan, foto hero sementara `public/hero-klinik.jpg`
  (ganti dengan foto klinik asli), smooth scroll, FAQ dengan indikator mengetik.
- [x] Halaman masuk: maskot kucing + kartu ringkas, tombol kembali ke beranda.
- [x] Sidebar admin lebih lebar (272 px), judul kategori, ikon Pegawai.
- [x] Tombol tambah membuka sheet kanan lewat `src/components/form-sheet.tsx`
  (Antrean, Pasien, detail pemilik, Jadwal, Farmasi, Vaksinasi, Rawat inap,
  Grooming, item Kasir). Form SOAP/diagnosis/resep tetap di halaman.
- [x] Pengaturan UI: tab profil, layanan + tarif, template WA. Data contoh di
  `src/app/admin/pengaturan/dummy.ts`.
- [x] Pegawai UI: daftar, tambah/ubah, reset password, nonaktifkan. Data contoh
  di `src/app/admin/pegawai/dummy.ts`.
- [!] Data Pengaturan/Pegawai masih contoh; backend belum disambungkan. Password
  sementara di UI dibuat di browser, wajib dipindah ke server saat produksi.
- [!] Temuan `AUDIT-UI-AREN.md` yang belum ditutup: sheet tidak menutup setelah
  simpan (#1/#2), menu bawah portal menutupi tombol (#3), tabel Jadwal terpotong
  di HP (#4), sidebar rendah (#5), `Date.now()` portal (#6), dan temuan sedang/
  rendah lainnya.
- [!] **Jangan merge `ui/revisi-aren` mentah-mentah.** Branch ini masih memakai
  rute pemilik lama (`/admin/pasien/[id]`) dan menghapus submenu Pemilik/Hewan
  dari Langkah 1. `src/lib/nav.ts` juga bentrok. Perlu rebase/rekonsiliasi
  dengan PR #3/#4 sebelum di-merge.

Verifikasi branch: `npm run check` hijau; manual 960 px & 390 px. E2E belum
dijalankan ulang untuk branch ini.

## UI Pasien — Langkah 1 & 2 (27 Nov 2026)

- [x] **Langkah 1** — branch `ui/pasien-nav-pemilik-hewan`, PR #3, merge `d06659a`.
  Submenu Pemilik/Hewan, sidebar collapsible, Pegawai `soon`, Pengaturan dibuka,
  rute pemilik pindah ke `/admin/pasien/pemilik/[id]`, daftar sementara.
  Verifikasi: `npm run check` hijau (285 test), E2E 7/7, smoke manual.
- [~] **Langkah 2** — branch `ui/pasien-detail-hewan`, PR #4 (open), commit `1827818`.
  Halaman `/admin/pasien/hewan/[id]`: identitas, pemilik, alergi/kondisi aktif,
  riwayat kunjungan + SOAP/diagnosis/tindakan, tautan kartu vaksin.
  `listMedicalHistoryByPet` ditambahkan di `src/lib/db/medical-records.ts`.
  Tombol Ubah memakai sheet kanan `PetForm`; setelah simpan kembali ke detail
  hewan lewat hidden input `redirectTo` yang divalidasi. Daftar pasien dan daftar
  hewan sekarang membuka detail hewan, bukan detail pemilik.
  Verifikasi: `npm run check` hijau (285 test, 37/37 SQL valid), E2E 7/7,
  smoke detail/sheet/simpan/fallback admin-owner.
- [ ] **Langkah 3** — rawat inap bento (berikutnya).

## M4 — Insight, Hardening, Go-Live

- [x] **M4.1 Audit keamanan dan RLS (27 Nov 2026)**
  - Audit route guard, Server Actions sensitif, adapter DB portal, RLS/grant,
    RPC security-definer, audit log, dan migration 0008/0010/0025/0028/0029/0030.
  - Live check: seluruh 36 tabel public memiliki RLS aktif; tidak ditemukan
    jalur IDOR lintas owner, akses klien ke area staf, atau akses role terbatas
    yang melewati guard/RLS. RPC stok, dispense, invoice, pembayaran, dan worker
    memvalidasi role atau dibatasi ke `service_role`.
  - Security Advisor: 5 view security-definer (kontrak booking publik + direktori
    staf ringkas, diterima sadar), `pg_trgm` di schema `public`, dan leaked-password
    protection belum aktif. Tidak ada health finding.
  - Performance Advisor: warning initplan RLS, policy permissive ganda, dan FK
    tanpa indeks. Ditunda karena optimasi bukan gap akses dan perlu benchmark.
  - Tidak ada migration atau perubahan kode pada slice ini. Leaked-password
    protection perlu diaktifkan di Dashboard Supabase; pemindahan `pg_trgm` dan
    perubahan view publik perlu uji kontrak booking anonim terlebih dahulu.
  - Verifikasi: typecheck, lint, 278 test, dan validate:sql (31/31) hijau.
- [x] **M4.2 Laporan pendapatan + panel owner**
  - `/admin/laporan` membaca hanya `payments.status = confirmed` berdasarkan `paid_at` pada rentang tanggal WIB; rincian dan total nominal rupiah tampil untuk owner/admin.
  - Tidak ada perubahan schema/migrasi. Akses dijaga guard halaman, RLS sesi, dan audit `report.revenue.view`; role lain mendapat notice tanpa query laporan.
  - Test role terlarang serta validasi nominal/tanggal ditambahkan di `revenue-report.test.ts`.
  - Verifikasi: typecheck hijau, lint 0 error (2 warning lama di QRIS portal), 281 test Vitest hijau, validate:sql 31/31, dan E2E `laporan.spec.ts` owner tampil + resepsionis ditolak (1 passed).
  - Ekstensi laporan: grafik harian untuk mode bulanan, agregasi bulanan berbasis `paid_at` WIB, filter layanan/dokter, ekspor CSV, dan cetak browser ke PDF. Tidak ada dependency atau migrasi baru.
  - Penyempurnaan: grafik interaktif memakai `recharts`, endpoint PDF server-side memakai `pdf-lib` di `/api/admin/laporan/pendapatan.pdf`; akses PDF owner/admin dan chart 30 titik data diverifikasi lewat Playwright.
- [~] Hardening: audit RLS, rate limit, backup, monitoring (audit kode/live selesai sebagian; gate manual masih terbuka)
- [ ] UAT, training, SOP, go-live

### M4.3 — Hardening dan kesiapan go-live (27 Nov 2026, belum selesai)

- Diperbaiki: `getSession()` sekarang hanya menganggap staf dengan `active = true` sebagai staf; berlaku bersama untuk halaman dan Server Action.
- Diverifikasi: endpoint PDF laporan memvalidasi sesi + role owner/admin di server; semua Server Action sensitif memakai `guardStaff`; tidak ditemukan penggunaan `user_metadata` untuk otorisasi.
- Live advisor: health kosong; security tersisa 5 view `SECURITY DEFINER`, `pg_trgm` di `public`, dan leaked-password protection; performance berisi temuan optimasi yang membutuhkan benchmark.
- Worker/otomasi memiliki retry, dead-letter, log kegagalan, claim lock, dan idempotensi tanggal WIB.
- Fixture E2E `tests/e2e/visit-to-receipt.spec.ts` sekarang memakai nama pemilik,
  nomor WhatsApp, dan nama hewan unik per run; tidak lagi memakai Budi/Milo seed,
  sehingga booking/kunjungan/invoice run lama tidak mempengaruhi selector.
- Keputusan limiter booking publik dicatat di `docs/GO-LIVE-M4.3.md`: Postgres
  Supabase shared/persistent via RPC atomik, digest HMAC IP + sinyal nomor,
  fail-closed, bukan map in-memory. Migrasi `0031_booking_rate_limit.sql` sudah
  diterapkan live; RLS, anon RPC, dan penolakan setelah batas diuji.
- UAT browser yang dapat dijalankan dengan environment saat ini lulus: owner
  laporan, resepsionis booking/check-in/kasir, dokter triase/SOAP/resep/dispense,
  klien portal/IDOR, serta akses farmasi/grooming/rawat inap/vaksinasi. Pembayaran
  transfer `confirmed` → invoice `paid` → kunjungan `paid` dan struk 58/80/A5
  lulus lewat E2E. Pending/failed/refunded dan paramedis end-to-end belum tercakup.
- [!] Belum gate go-live: leaked-password protection, SMTP/Confirm email, backup/restore drill, rate limit booking publik, monitoring worker/cron, UAT penuh, SOP, dan rollback produksi perlu tindakan manual. Detail: `docs/GO-LIVE-M4.3.md`.

Verifikasi sesi 27 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run typecheck` | hijau |
| `npm run lint` | 0 error; 2 warning lama `no-img-element` di QRIS portal |
| `npm run test` | hijau, 283 test / 20 file |
| `npm run validate:sql` | hijau, 31/31 file valid |
| `npm run test:e2e` | hijau, 7/7 Chromium |

Verifikasi lanjutan limiter:

| Cek | Hasil |
|---|---|
| `0031_booking_rate_limit` | diterapkan ke Supabase live |
| RLS bucket | aktif; anon SELECT ditolak |
| RPC anon | boleh execute; panggilan ke-4 pada jendela sama ditolak |

## M5 — Opsional: AI

- [ ] Ringkasan SOAP (draft, wajib approve)
- [ ] Draft balasan chat (tidak auto-send)
- [ ] Prediksi stok


## M4.4 - Perbaikan hasil audit (27 Nov 2026)

Audit menyeluruh menemukan 20 masalah. Yang sudah diperbaiki:

- [x] **Booking atomik** — `public.confirm_booking()` membuat owner/pet/visit dan
  menautkan booking dalam satu transaksi. `confirmBookingWithVisit` dihapus.
- [x] **Anon tidak lagi menulis booking langsung** — INSERT dicabut, satu pintu
  lewat `public.create_booking()` (validasi jadwal, jam libur, jendela 60 hari,
  limiter). Nomor rujukan dibuat di SQL.
- [x] **Limiter tidak bisa dilewati** — jendela waktu dihitung di database, bukan
  dari parameter pemanggil; RPC limiter tidak lagi bisa dipanggil anon.
- [x] **Idempotensi pembayaran** — kunci dibuat sekali per render halaman dan
  dikirim lewat hidden input.
- [x] **Tabel uang tertutup** — `payments` hanya bisa ditulis lewat RPC; grant
  INSERT/UPDATE/DELETE dicabut, policy `payments_write` dihapus; trigger
  `payments_guard_total` menolak nominal melebihi sisa tagihan.
- [x] **Dispense butuh approval dokter** — trigger `prescriptions_guard_dispense`.
- [x] **Worker WA** — timeout 15 dtk ke OpenWA, 30 dtk ke Supabase, backoff punya
  fallback sehingga pesan tidak menggantung saat `max_attempts > 5`.
- [x] **Penagihan tidak tiap hari** — hanya hari ke-1, 7, 14, 30.
- [x] **Booking pending kedaluwarsa** — dibatalkan otomatis oleh automation harian.
- [x] **Void invoice** (owner/admin, hanya bila belum ada pembayaran) + audit.
- [x] **Baris Rp 0 ditandai** "Belum bertarif" di rincian invoice.
- [x] **Retry nomor antrean** hanya untuk konflik `visits_queue_unique`.
- [x] **TRUNCATE/REFERENCES/TRIGGER** dicabut dari anon & authenticated.
- [x] **`auth_rls_initplan`** diperbaiki pada staff, owner_users, medical_records,
  audit_logs; 7 index FK/limiter ditambahkan.
- [x] **Kode mati** — `_create_invoice_from_visit_legacy`, `bookingReference`,
  `body.json`, `body2.json` dihapus.

Migrasi 0032-0036 diterapkan ke Supabase live dan diuji:
`create_booking` menolak slot lewat/jam di luar jadwal, jalur sukses membuat baris
( lalu dihapus ), `confirm_booking` membuat owner+pet+visit dalam satu transaksi
(rollback diuji), `record_invoice_payment` tetap jalan dengan trigger baru.

Sengaja **tidak** diubah (alasan):

- Harga tindakan: tabel `treatments` belum punya tarif; menambah tabel harga
  adalah fitur, bukan perbaikan. Untuk sementara baris Rp 0 ditandai di UI.
- Unique nomor telepon pemilik: satu nomor sah dipakai beberapa pemilik (keluarga).
- Pindah `pg_trgm` ke schema `extensions`: tiga index trigram bergantung padanya.
- Refund setelah pembayaran: butuh keputusan bisnis; void hanya untuk belum dibayar.

Verifikasi: `npm run check` hijau (285 test / 21 file, 37/37 SQL valid).

## M4.5 - Merge UI `ui/audit-aren` + beranda data asli (27 Nov 2026)

Branch `ui/audit-aren` (3 commit, 53 file, hanya tampilan) di-merge ke
`feat/m2-operasional`. Tidak ada migrasi atau logika server di branch itu.

Sesudah merge, yang dibereskan:

- [x] **Beranda admin tidak lagi data contoh.** Angka diambil dari database:
  antrean aktif (`v_visit_queue`), selesai hari ini, pendapatan hari ini
  (`getRevenueReport` — hanya pembayaran confirmed), booking menunggu, vaksin
  jatuh tempo <= 7 hari, batch kedaluwarsa < 60 hari, dan total tagihan belum
  lunas. Badge "Data contoh" dan tanggal hardcoded dihapus.
- [x] **E2E antrean** disesuaikan: UI antrean memakai kartu, jadi nomor dibaca
  dari `data-queue-number` pada `<li>` (bukan `td` tabel).
- [x] **`npm run typecheck` menjalankan `next typegen` lebih dulu.** Tanpa itu,
  clone bersih gagal di `LayoutProps` (tipe global Next 16 baru ada setelah
  generate).
- [x] **Build Vercel `/admin` gagal** karena `new Date()` di `todayWib()` saat
  prerender. Ditambahkan `await connection()` di awal halaman (pola sama dengan
  halaman admin lain); `/admin` kini dynamic.

Masih terbuka dari branch itu:

- Alamat & jawaban FAQ di `src/lib/clinic-info.ts` / `src/app/page.tsx` masih
  contoh; harus diganti data klinik sebenarnya.
- Foto landing: `ui/revisi-aren` memakai foto sementara Unsplash di
  `public/hero-klinik.jpg`; ganti dengan foto klinik asli.
- Booking dari portal belum menautkan akun klien. (Dikoreksi M4.28: sudah terikat
  sejak M4.27/D5.)
- Halaman "segera": Pengingat. Pengaturan & Pegawai sudah di-merge di M4.6
  (Dikoreksi M4.28: keduanya sudah DB-backed.)

## M4.6 - Rekonsiliasi UI `ui/revisi-aren` + CRUD pasien (28 Nov 2026)

Branch `ui/aren-reconcile` dibuat dari `feat/m2-operasional` @ `95b173a`.
UI Aren diadaptasi manual, bukan merge mentah: branch lamanya menghapus halaman
Langkah 2 (`/admin/pasien/hewan/[id]` dan riwayat medis per hewan).

- [x] Port `form-sheet`, halaman Pengaturan & Pegawai, landing/login/layout,
  `globals.css`, foto hero, serta pemakaian form sheet di antrean, farmasi,
  grooming, jadwal, kasir, rawat inap, dan vaksinasi.
- [x] Menu **Pasien** sekarang hanya toggle: tanpa href, isinya submenu
  **Pemilik** dan **Hewan**. `/admin/pasien` dialihkan ke
  `/admin/pasien/pemilik` agar tautan lama tidak rusak.
- [x] Submenu Pemilik punya CRUD: daftar + pencarian, tambah, ubah, arsip.
  Daftar memakai `listOwners` sehingga pemilik tanpa hewan tetap muncul.
- [x] Submenu Hewan punya CRUD: daftar + pencarian, tambah (pilih pemilik),
  ubah, arsip. Data lengkap dari `listPetsForAdmin`.
- [x] Soft delete: migrasi `0037_owner_archive.sql` menambah
  `owners.archived_at`, indeks parsial, dan memperbarui
  `v_patient_directory` agar hanya menampilkan pemilik/hewan aktif.
  Mengarsipkan pemilik otomatis mengarsipkan semua hewannya.
  Audit: `owner.update`, `owner.archive`, `pet.archive`.
- [x] Pengaturan & Pegawai dulu data contoh dengan penanda `TODO(backend)`.
  (Dikoreksi M4.28: sekarang DB-backed; password dibuat di server.)
- [x] E2E disesuaikan dengan form sheet. `visit-to-receipt` menambah 10 unit
  Amoxicillin per run supaya dispense tidak bergantung pada sisa stok seed.

Verifikasi sesi 28 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 285 test / 21 file; 38/38 SQL valid |
| `npm run test:e2e` | hijau; 8/8 Chromium (termasuk `pasien-crud.spec.ts`) |
| `0037_owner_archive` | diterapkan ke Supabase live |
| Smoke UI | toggle Pasien, redirect `/admin/pasien`, daftar Pemilik/Hewan, Pengaturan, Pegawai |

Catatan/risiko:

- Soft delete belum mencabut akses login portal pemilik yang diarsipkan.
- Pengaturan & Pegawai belum tersambung ke database. (Dikoreksi M4.28: sudah
  DB-backed.)
- Arsip pemilik dilakukan dua update berurutan (hewan lalu pemilik), belum
  dalam satu transaksi; kegagalan langkah kedua menyisakan pemilik aktif tanpa
  hewan dan bisa diulang.

## M4.7 - Audit log, rawat inap bento, pembersihan data live (28 Nov 2026)

Branch `feat/audit-log-rawat-inap-bento` (dari `ui/aren-reconcile`).

- [x] **Audit log** `/admin/audit-log`: tabel 20 baris/halaman, pagination angka
  dengan elipsis (`src/components/pagination.tsx`), detail sheet berisi before/after,
  pelaku, entitas, IP, dan user agent. Label aksi/entitas di
  `src/lib/domain/audit.ts`. Hanya owner/admin; peran lain melihat kartu
  "Akses terbatas" walau membuka URL langsung.
- [x] **Rekam medis** dapat dibaca owner/admin (menu + policy SELECT di migrasi
  `0039_medical_record_read.sql`). Menulis SOAP, diagnosis, tindakan, dan
  menyetujui dosis tetap dokter (`vet`); dispense tetap dokter/paramedis.
- [x] **Rawat inap** jadi dashboard bento: 4 kartu (tersedia, terpakai, isolasi,
  rusak), tabel hewan dirawat dengan aksi per baris, daftar kandang tersedia
  (ukuran + tarif harian), dan kartu riwayat di bawah. Catatan harian pindah ke
  sheet dari tombol **Catatan**.
- [x] **Kelola kandang** (owner/admin): tambah/ubah kode, tipe, ukuran, tarif,
  kapasitas, dan status. "Rusak" = `kennels.active = false`. Migrasi
  `0038_rawat_inap_kandang.sql` menambah `size_label` + `daily_rate`.
- [x] Audit aksi kandang: `kennel.create`, `kennel.update`.

### Pembersihan data live

Data uji transaksional dihapus, master data dipertahankan:

| Dipertahankan | Dihapus |
|---|---|
| Akun `klien@klinik.test` + pemilik Budi Santoso + hewan Milo & Luna (profil, alergi, berat) | Akun `owner@klinik.test` |
| 4 staf (admin, dokter, resepsi, paramedis), layanan, obat, program vaksin, kandang, jadwal | Kunjungan, rekam medis, resep, invoice, pembayaran, rawat inap, grooming, booking, vaksinasi, batch/stok, outbox/webhook, seluruh audit log |

- Semua tabel transaksional di-`TRUNCATE ... RESTART IDENTITY CASCADE` (melewati
  trigger append-only). Stok kembali 0, `invoice_number_seq` mulai dari 1.
- Seluruh baris transaksi/audit lama dibersihkan (truncate); tersisa 1 pemilik,
  2 hewan, 4 staf, 5 kandang. Tarif kandang diisi awal: isolasi Rp250.000, inap
  Rp150.000, penitipan Rp100.000 per hari.

Verifikasi sesi 28 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 294 test / 23 file; 40/40 SQL valid |
| `npm run build` | sukses; `/admin/audit-log` dan `/admin/rawat-inap` dinamis (ƒ) |
| E2E | rawat inap, portal, audit log (admin + non-manajemen), vaksinasi tab kartu: lulus |
| Migrasi 0038/0039 | diterapkan ke Supabase live |
| Login klien setelah cleanup | berhasil; beranda Budi, Milo, Luna tampil; tagihan kosong |
| Login owner lama | gagal (akun sudah dihapus) |
| `audit_logs` | 0 baris; halaman menampilkan empty state |

Catatan/risiko:

- Audit hanya mencatat aksi yang sudah diinstrumentasi; login/logout belum.
- Tarif kandang di atas adalah nilai awal, bukan harga resmi klinik.
- Owner role tetap dikenali untuk baca rekam medis, tetapi akun owner sudah
  tidak ada; bila perlu, buat akun owner baru lewat Supabase Auth + baris `staff`.

## M4.8 - Redesign antrean: panel pasien aktif (28 Nov 2026)

Mockup disetujui: `antrean-panel-aktif.html` (pembanding lama: `antrean-opsi-a.html`).

- [x] **`/admin/antrean`** dirombak: 4 kartu statistik ringkas, banner booking
  siap check-in dengan tombol check-in cepat, panel pasien aktif (nomor antrean
  besar, pemilik, keluhan, dokter, waktu tunggu), daftar antrean berikutnya di
  samping, dan tabel riwayat hari ini di bawah.
- [x] **Panel aktif** = kunjungan `in_exam` (fallback `treatment`). Tombol aksi
  memakai `availableTransitions`; urutan tombol di panel: selesai periksa →
  tindakan → batal. Nomor darurat beraksen merah.
- [x] **Antrean berikutnya** tetap `li[data-queue-number]` (dipakai E2E), dengan
  pencarian + filter status lewat `searchParams` (server-side, tanpa JS baru).
- [x] **Riwayat** dari `listQueueHistory()` (`src/lib/db/queue.ts`): kunjungan
  `completed`/`paid`/`cancelled`/`no_show` hari ini, relasi pemilik lewat
  `pets.owners` (tidak ada FK langsung `visits.owner_id`), waktu selesai jatuh
  ke `updated_at` bila `finished_at` kosong.
- [x] **Check-in cepat** `QuickCheckIn` di banner memakai `checkInAction` yang
  sama; sheet "Tambah pasien" (walk-in + booking) tetap ada.
- [x] Triage tetap `<details>` di dalam baris (bukan sheet) agar form dan
  E2E tetap satu lingkup; label tombol tetap "Tanda vital".
- [x] E2E `visit-to-receipt.spec.ts` disesuaikan: setelah "Periksa", pasien ada
  di `[data-testid="active-patient"]`, lalu "Selesai periksa" dari panel.

File kunci: `src/app/admin/antrean/page.tsx`, `forms.tsx`,
`src/lib/db/queue.ts`, `docs/RENCANA-BERIKUTNYA.md`.

Verifikasi 28 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 294 test / 23 file; 40/40 SQL valid |
| Render live (admin@klinik.test) | kosong → check-in → triase → periksa → hero tampil; desktop 1440 + mobile 390 |
| Riwayat | baris `Dibatalkan` tampil dengan waktu dari `updated_at` |
| Query riwayat | perbaikan relasi `pets.owners` setelah error schema cache |

Catatan:

- Satu kunjungan uji **Luna / Budi Santoso** (nomor 01, dibatalkan) tertinggal di
  DB live dari verifikasi visual. Tidak mengganggu antrean; bisa dibersihkan
  saat truncate berikutnya.
- Tanda vital tidak ditampilkan di panel aktif karena `QueueRow` belum membawa
  data `vitals`; perlu query tambahan bila ingin ditampilkan.
- Rencana lanjutan (audit keamanan, performa, onboarding tour) ada di
  `docs/RENCANA-BERIKUTNYA.md`.

---

## M4.9 - Audit keamanan OWASP (28 Nov 2026)

Branch `feat/audit-keamanan-owasp` (dari `feat/antrean-panel-aktif` @ `8735eee`).
Laporan lengkap: `docs/AUDIT-KEAMANAN.md` (14 temuan, peringkat + bukti + status).

Temuan yang diperbaiki (commit terpisah):

| ID | Tingkat | Perbaikan | Commit |
|---|---|---|---|
| K-01 | Kritis | Signup hanya menautkan pemilik yang baru dibuat; staf owner/admin menautkan akun lewat `link_owner_portal` | `d68e85a` |
| T-01 | Tinggi | Security header + CSP Report-Only + `poweredByHeader: false` | `7760f37` |
| T-02 | Tinggi | Digest nomor limiter booking dihitung di RPC, tidak lagi dari pemanggil | `4e23ccb` |
| S-01 | Sedang | `shadcn` → devDependencies (`npm audit --omit=dev` = 0) | `7f6ee95` |
| S-04 | Sedang | `audit_logs.ip`/`user_agent` diisi dari header + validasi `net.isIP` | `70d0937`, `3f3d7d5` |
| S-05 | Sedang | Unggahan gambar hanya PNG/JPEG/WebP; spec ikut diperbarui | `d881149` |
| R-01 | Rendah | 14 komponen `ui/*` memakai `@/lib/utils`, paket `cn` dihapus | `7f6ee95` |

Migrasi live: `0040_booking_rate_limit_key`, `0041_client_portal_link`.

Verifikasi 28 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 298 test / 24 file; 42/42 SQL valid |
| `npm audit --omit=dev` | 0 vulnerability (sebelum 4 moderat) |
| `curl -I /` | CSP Report-Only, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy; tanpa `X-Powered-By` |
| T-02 live | 3 booking nomor sama lolos, ke-4 ditolak walau digest IP dirotasi; 0 baris sisa |
| K-01 live | signup nomor baru → 1 link; nomor lama → 0 link + audit `linked=false`; admin link → 1 link; klien/anon ditolak |
| K-01 live | tautkan ulang `23505`, email tak terdaftar `P0002`, akun staf `22023`, klien `42501`, anon tanpa execute |

Tindakan manual yang tersisa (tidak bisa dari kode):

- [ ] Aktifkan **Prevent use of leaked passwords** (butuh paket Pro; pada Free
  diterima sebagai risiko — lihat S-02 di laporan audit).
- [ ] Pastikan **Confirm email** aktif / SMTP produksi.
- [x] Turnstile di `/booking` (widget + siteverify, action `booking`); tinggal
  isi `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` di Vercel.
  Bypass lewat RPC langsung tetap menjadi risiko sisa T-02.

Tindak lanjut (di branch `perf/baseline`, commit `7b0f283`): S-03 audit
`auth.login`/`auth.logout` (login gagal belum) dan R-02 pesan error login/signup
dipetakan ke pesan aman.

Tindak lanjut Turnstile (28 Nov 2026): widget di form booking, siteverify +
cek `action`/`hostname` di `createBookingAction`, reset token sekali pakai, CSP
`challenges.cloudflare.com`, dan `emailRedirectTo` ke `<origin>/masuk` pada
`signUpAction`. File kunci: `src/lib/security/turnstile.ts`,
`src/components/turnstile.tsx`, `src/app/booking/actions.ts`,
`src/app/masuk/actions.ts`.

Verifikasi: `npm run check` hijau (309 test / 25 file; 42/42 SQL) dan
`npm run build` hijau. Widget ter-render di `/booking` (Playwright) dan token
uji dihasilkan dengan test key. Siteverify dengan secret asli belum diuji —
menunggu `TURNSTILE_SECRET_KEY` diisi.

Temuan yang sengaja diterima/ditunda: sisa S-03 (login gagal/lockout), R-03
(`pg_trgm` di public), R-04 (view SECURITY DEFINER), R-05 (webhook belum ada),
R-06 (deny-all limiter). Alasan ada di laporan.

Berikutnya: langkah 2 rencana — baseline performa (Lighthouse + Playwright) untuk
`/admin`, `/admin/antrean`, `/admin/laporan`, `/admin/kasir`, `/portal`.

---

## M4.10 - Baseline performa (28 Nov 2026)

Branch `perf/baseline` (dari `feat/audit-keamanan-owasp` @ `0d8fc3d`).
Laporan lengkap: `docs/PERFORMA-BASELINE.md`; angka mentah
`docs/PERFORMA-BASELINE.json`; skrip `scripts/perf-baseline.mjs`
(Lighthouse 12.8 + Playwright, sesi login nyata, build produksi).

- [x] Ukur 5 halaman × 2 viewport (390 mobile + 1440 desktop): LCP, TBT
  (proksi INP), CLS, TTFB, FCP, jumlah request, ukuran bundle, query.
- [x] Identifikasi query lewat `pg_stat_statements` + Performance Advisor
  (`postgres_logs` Supabase tidak mencatat statement duration).
- [x] Usulan perbaikan berurutan (7 item, dampak × risiko) di laporan.

Temuan utama: CLS 0 semua halaman; LCP 3,1–3,9 dtk throttled (0,9–1,5 dtk
lokal); TBT 171–345 ms; `/admin/laporan` terberat (JS decoded 958 KB,
hampir seluruhnya recharts eager, skor desktop 0,63); TTFB server 85–341 ms
dengan data hampir kosong; tidak ada query aplikasi lambat (mean < 25 ms),
tapi 35 FK tanpa indeks + 31 tabel dengan policy permissive ganda adalah
risiko saat data tumbuh.

Perbaikan yang diusulkan (urutan): recharts `next/dynamic` → `getSession()`
`cache()` + join → proxy lewati path publik → rapikan font (4 keluarga → 3)
→ Suspense dashboard → impor simple-icons per ikon → migrasi indeks FK/policy
(perlu konfirmasi sebelum diterapkan).

Verifikasi 28 Nov 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau (lihat di bawah) |
| Ukur ulang | `node scripts/perf-baseline.mjs` setelah build produksi |

Catatan/risiko:

- Baseline diukur dengan data live hampir kosong (4 staf, 1 pemilik, 0
  invoice) — beban produksi akan lebih besar; angka adalah lantai, bukan
  plafon.
- Lighthouse memakai throttling simulasi; TBT dipakai sebagai proksi INP
  (INP butuh interaksi nyata / data field).
- `next.config.ts`/CSP tidak disentuh sesuai instruksi.



---

## M4.11 - Perbaikan performa + ukur ulang (28 Nov 2026)

Lanjutan M4.10, branch `perf/baseline`. Enam commit, satu per langkah;
`npm run check` hijau setelah masing-masing (309 test / 25 file, termasuk
test Turnstile dari sesi paralel).

| # | Perbaikan | Commit |
|---|---|---|
| 1 | recharts → `next/dynamic` + skeleton (`revenue-chart.tsx` + `-impl.tsx`) | `503d71c` |
| 2 | `getSession()` `cache()` + batch staff/owner paralel + test peran | `b89a795` |
| 3 | proxy lewati Supabase Auth untuk path non-`/admin`,`/portal` | `f62a95a` |
| 4 | font: buang Geist | `7407afd` |
| 5 | dashboard "Perlu perhatian" → `<Suspense>` + skeleton | `b229360` |
| 6 | simple-icons: verifikasi tree-shake (tanpa ubah impor) | `23985f7` |

Hasil ukur ulang (tabel before/after di `docs/PERFORMA-BASELINE.md`):

- `/admin/laporan`: JS decoded **958 → 553 KB**; skor desktop **0,63 → 0,71**;
  TBT 291 → 184 ms. Recharts jadi chunk sendiri (409 KB, unduh saat grafik
  dirender).
- TBT turun 97–308 ms dan skor naik 0,05–0,17 di semua halaman; CLS tetap 0.
- `/portal` −4 request, halaman admin −1–2.
- Desktop masih 0,68–0,77: sisa gap di TTFB/streaming server, bukan JS.

Verifikasi:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau (0 error, 2 warning lama `no-img-element`) |
| `npm run build` | sukses; recharts terpisah di `0ve8cwbiecutg.js` (409 KB) |
| Ukur ulang | 5 halaman × 2 viewport, skrip + sesi login sama |

Catatan/risiko: item 7 (indeks FK + gabung policy permissive) belum
dikerjakan — butuh konfirmasi. Setelah item 3, refresh token yang dirotasi
saat render `/masuk`/`/booking` tidak disimpan proxy → user idle > 1 jam bisa
perlu login ulang; perbaikan: tambahkan path itu ke proxy. Penyimpangan item
2 (cache + batch, bukan 1 request) dan item 4 (preload Poppins tetap) beserta
alasannya ada di laporan. Item 6 ternyata tidak perlu ubah kode: barrel
`simple-icons` sudah tree-shake, terverifikasi 6 ikon di chunk klien.

Berikutnya: item 7 (migrasi indeks FK + policy) setelah konfirmasi, atau
langkah fitur berikutnya di `docs/RENCANA-BERIKUTNYA.md`.

---

## M4.12 - Navigasi terasa lambat (28 Nov 2026)

Branch `perf/navigation` (dari `master` @ `d1dfce6`). Keluhan: pindah menu dan
landing → booking terasa beberapa detik. M4.10/M4.11 mengukur LCP/TBT halaman
tunggal; masalah ini bukan render awal, melainkan **navigasi klien** — setiap
klik menunggu server selesai render sebelum ada apa pun di layar.

Penyebab, berurutan menurut dampak:

1. Tidak ada `loading.tsx` di `admin`, `portal`, `booking`; semua halaman
   `instant = false` (butuh sesi) sehingga tidak ada prefetch parsial.
2. `src/app/template.tsx` menjalankan animasi `page-in` 0,4 dtk pada **setiap**
   navigasi, jadi konten baru selalu datang "telat" walau datanya sudah siap.
3. `getUser()` di `getSession()` dan di `proxy.ts` = satu roundtrip Auth
   (proyek di `ap-southeast-1`, ~300 ms) pada tiap navigasi.
4. Query berurutan yang tidak perlu (detail pemilik, riwayat, laporan, batch
   kedaluwarsa).

Perbaikan:

| # | Perubahan | File |
|---|---|---|
| 1 | Hapus `template.tsx` + CSS `.page-in` | `src/app/template.tsx`, `globals.css` |
| 2 | Skeleton instan untuk tiga area | `admin/loading.tsx`, `portal/loading.tsx`, `booking/loading.tsx` |
| 3 | `getClaims()` (verifikasi JWT lokal via JWKS ES256) ganti `getUser()`; `hasAuthCookie()` baru | `src/lib/auth/session.ts`, `src/proxy.ts` |
| 4 | Pengunjung anonim `/booking` tidak memanggil Auth sama sekali | `src/app/booking/page.tsx` |
| 5 | Pemilik + hewan + alergi/riwayat dalam satu tahap paralel | `src/lib/db/patients.ts` |
| 6 | Riwayat/akun portal tidak memanggil sesi ulang; owner dimuat paralel dengan kunjungan | `src/app/portal/[section]/page.tsx` |
| 7 | Filter + laporan pendapatan paralel; batch kedaluwarsa + satuan obat paralel | `admin/laporan/page.tsx`, `lib/db/inventory.ts` |

Hasil (build produksi, server lokal, staf login):

| Ukur | Sebelum | Sesudah |
|---|---|---|
| Klik menu admin → URL berubah | 387–544 ms | 55–156 ms (skeleton langsung) |
| Landing → `/booking` | 322 ms | 67–79 ms |
| `/portal/riwayat` isi tampil | ~1420 ms | ~374 ms |
| `/portal/akun` isi tampil | ~888 ms | ~379 ms |

Verifikasi:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 311 test / 25 file; 42/42 SQL valid |
| `npm run build` | sukses |
| E2E `portal.spec.ts`, `farmasi.spec.ts` | 2 passed (produksi, `E2E_BASE_URL=:3011`) |

Catatan/risiko:

- Angka diukur dengan data live hampir kosong; isi halaman tetap 300–900 ms
  pada halaman berat (`/admin/farmasi` ~880 ms) karena tiap tahap query ke
  Supabase `ap-southeast-1` ±300 ms. Angka klik-to-URL sudah kecil karena
  skeleton; isi menyusul.
- `getClaims()` memverifikasi tanda tangan lokal, tetapi sesi yang hampir
  kedaluwarsa tetap butuh refresh ke Auth. Refresh hanya disimpan bila request
  melewati proxy — `/booking` dan `/masuk` sengaja dilewati proxy (M4.11), jadi
  risiko "login ulang setelah idle > 1 jam" dari M4.11 belum berubah.
- `getClaims()` mengandalkan JWKS ter-cache di proses server; bila Supabase
  memutar kunci, klaim lama bisa gagal sampai cache JWKS kedaluwarsa (default
  library). Uji ulang login setelah deploy pertama.
- Ditolak: memindahkan `writeAudit` `/admin/laporan` ke `after()` — error
  `used cookies() inside after() while rendering`.
- Langkah berikutnya yang berdampak paling besar bukan lagi frontend:
  menaruh deployment di region yang sama dengan Supabase (`ap-southeast-1`),
  atau menggabungkan query lintas tabel jadi view/RPC.

---

## M4.13 - Indeks FK + satu policy per aksi (29 Nov 2026)

Menutup item 7 M4.11 (ditunda karena perlu konfirmasi). Semua perubahan hanya
di database; tidak ada perubahan kode aplikasi. Diterapkan ke Supabase lewat MCP.

| Migrasi | Isi |
|---|---|
| `0042_fk_indexes.sql` | 35 indeks penutup FK: 34 kolom tunggal + komposit `visits (pet_id, owner_id)` |
| `0043_policy_merge.sql` | 28 policy `for all` dipecah jadi INSERT/UPDATE/DELETE; tiga aksi yang masih ganda digabung (visits INSERT, owners UPDATE, pets UPDATE) |
| `0044_policy_merge_pets.sql` | tiga tabel terlewat: `pet_weights`, `pet_allergies`, `pet_conditions` |
| `0045_fix_staff_read.sql` | koreksi SELECT staf pada `owners`/`pets`/`visits` setelah `for all` dipecah |

Alasan: policy `for all` + policy SELECT membuat Postgres mengevaluasi dua policy
permissive (OR) untuk setiap SELECT, dan `app.has_role()` ikut berjalan dua kali.
Setelah dipecah, SELECT hanya mengevaluasi satu policy. Semantik izin tidak
berubah: `using` lama = using UPDATE/DELETE, `with check` lama = with check
INSERT/UPDATE; untuk SELECT, jalur staf yang dulu dilayani policy `for all`
dipindahkan ke policy baca (0045).

Verifikasi:

| Cek | Hasil |
|---|---|
| Performance Advisor | `unindexed_foreign_keys` **35 → 0**; `multiple_permissive_policies` **31 → 0**; `unused_index` 11 → 46 (indeks baru belum terpakai) |
| Uji RLS langsung (`set role authenticated`) | admin & resepsionis insert+lalu baca `owners`/`pets`; dokter insert obat; klien ditolak insert `owners` |
| `npm run check` | hijau; 311 test / 25 file; 45/45 SQL valid |
| `npm run build` | sukses |
| E2E produksi `:3011` | `portal`, `farmasi`, `pasien-crud`, `grooming` lulus |

Catatan/risiko:

- E2E penuh tidak hijau karena tiga hal di luar migrasi: `laporan` butuh user
  `owner@klinik.test` yang tidak ada di DB live; `rawat-inap` memilih baris
  `Luna` lama (dua stay aktif dari run sebelumnya) sehingga kandang baru tidak
  terlihat; `visit-to-receipt` tertahan Turnstile di lingkungan ini.
- `unused_index` naik karena 35 indeks baru belum pernah dipakai. Tinjau setelah
  ada trafik; buang yang tetap nol agar biaya tulis tidak naik.
- Policy per tabel kini 3 (INSERT/UPDATE/DELETE) + 1 baca. Perubahan izin tulis
  berikutnya harus menyentuh tiga policy itu, bukan satu `for all`.
- Belum ada test RLS otomatis di repo; pemeriksaan di atas manual lewat MCP.

Berikutnya: region deploy `ap-southeast-1` (butuh akses/plan Vercel) atau
view/RPC gabungan untuk halaman berat.

---

## M4.14 - Audit performa DB + helper RLS sekali per query (29 Nov 2026)

Audit penuh `pg_stat_statements` dan struktur database; laporan di
`docs/AUDIT-PERFORMA-DB.md`. Hanya database yang berubah; tidak ada kode
aplikasi. Diterapkan ke Supabase lewat MCP.

Temuan utama: 139.188 panggilan / 164 s dalam 8 hari, rata-rata 1,18 ms, tidak
ada query aplikasi di atas 25 ms. ~30% waktu DB habis di introspeksi
Studio/PostgREST (`pg_available_extensions`, `pg_timezone_names`, schema cache),
bukan aplikasi.

Dua masalah nyata, keduanya memperburuk secara linear dan sudah diperbaiki:

| Migrasi | Isi |
|---|---|
| `0046_rls_initplan_wrap.sql` | 28 policy: `app.has_role()`/`is_staff()`/`current_owner_id()` dibungkus `(select ...)` agar jadi InitPlan, bukan per baris |
| `0047_perf_indexes.sql` | `invoices (created_at desc)`, `booking_requests (created_at desc)`, `payments (status, paid_at desc)`; buang `payments_status_idx` yang jadi duplikat |

Bukti (data sintetis dalam `ROLLBACK`, role `authenticated`):

| Query | Sebelum | Sesudah |
|---|---|---|
| `v_drug_stock` — 1.000 batch / 20.000 pergerakan | 1.969 ms | 18 ms |
| `v_invoice_summary` limit 100 — 20.000 invoice | 2.005 ms | 2,8 ms |

Verifikasi:

| Cek | Hasil |
|---|---|
| Policy memanggil helper per baris | 0 (122/130 memakai `(select app.…)`; 8 sisanya tidak memanggil helper) |
| Uji RLS `authenticated` | staf & klien melihat jumlah baris yang sama seperti sebelum migrasi |
| `npm run check` | hijau |
| Validasi SQL | 47/47 |

Sengaja **tidak** diubah:

- `v_batch_remaining` masih menjumlah seluruh ledger. Tetap benar dan cukup
  cepat sampai ~100 ribu `stock_movements` (±20 ms pada 20 ribu). Tabel saldo
  atau trigger saldo menduplikasi kebenaran ledger — tolak sampai ambang itu.
- `v_patient_directory` (3 subquery berkorelasi): 11,5 ms daftar / 16,2 ms
  pencarian pada 5.000 hewan. Trigram belum terpakai karena `ilike` lewat view.
- Indeks `idx_scan = 0` (46, termasuk 35 dari 0042) belum dibuang; tinjau setelah
  30 hari trafik.
- Tidak ada tabel redundan yang dihapus.

Catatan/risiko:

- Masih belum ada test RLS otomatis; pemeriksaan izin manual lewat MCP.
- `ALTER POLICY` berikutnya harus mempertahankan pola `(select …)`; helper yang
  ditulis langsung akan mengembalikan biaya per baris.
- `pg_timezone_names` 48 koneksi dingin × 220 ms: perbaikan ada di pooler/region,
  bukan SQL. Region deploy `ap-southeast-1` masih jadi langkah berikutnya.

Berikutnya: region deploy `ap-southeast-1`, lalu tinjau indeks nol setelah
trafik nyata.

---

## M4.15 - Check-in walk-in satu langkah + email wajib (29 Nov 2026)

Basis pindah ke `origin/backend/aren-auth-pegawai-klien` (`de10e8b`, fast-forward
`master`): `owners` → `clients`, `owner_users` → `client_users`,
`owner_id` → `client_id`, peran staf `owner` dihapus. Semua kode baru memakai
nama klien; tipe TS `Owner*` dipertahankan agar diff kecil.

Perubahan fitur:

- **Antrean walk-in satu langkah.** Form "Tambah pasien" memilih hewan lama
  atau `＋ Tambah hewan baru / lainnya…`; hewan baru bisa ditautkan ke klien
  terdaftar atau klien baru (nama, WhatsApp, email, alamat). Klien/hewan baru
  disimpan lewat `insertOwner` → `insertPet` → `createWalkInVisit`, lengkap
  dengan audit `client.create` / `pet.create`.
- **Layanan wajib.** Walk-in wajib memilih layanan; booking hanya wajib memilih
  layanan bila `visits.service_id` masih kosong. Tombol check-in cepat
  disembunyikan untuk booking tanpa layanan. Invoice tidak lagi bisa kosong.
- **Email wajib.** `clients.email` NOT NULL + backfill placeholder
  `noemail+<id>@placeholder.local`; `booking_requests.email` baru; form klien,
  walk-in, dan booking publik mewajibkan email. `link_client_portal` mengganti
  placeholder dengan email akun portal.
- **Booking publik** mengirim email ke `create_booking` (10 argumen);
  `confirm_booking` membuat klien dengan email dari request.

Migrasi: `0056_client_email_walkin.sql` diterapkan ke Supabase lewat MCP
(`clients.email` NOT NULL, `booking_requests.email` NOT NULL, `create_booking`
10 argumen, `v_confirmed_visits` + `service_id`/`service_name`).

Verifikasi:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 330 test / 29 file; 56/56 SQL valid |
| E2E `pasien-crud` | lulus (form klien wajib email) |
| Smoke UI antrean | kartu Walk in/Booked di atas form; walk-in baru menampilkan field hewan/klien/layanan; toggle klien baru memunculkan email wajib |
| Live DB | `clients.email` NOT NULL, 0 kosong, 4 placeholder; `create_booking` 10 argumen; view 13 kolom |

Catatan:

- `git stash` `wip: antrean walk-in + email wajib (base master)` disimpan sebagai
  cadangan; migrasi lama `0048_owner_email_walkin.sql` dihapus (bentrok nomor).
- Belum ada test otomatis untuk aksi check-in; jalur gagal ditutup validasi
  domain + pesan form. Tambah test aksi bila logika makin bercabang.
- Email klien tidak unik (data lama punya email ganda); format hanya divalidasi
  aplikasi/RPC booking, bukan constraint DB.

Berikutnya: commit pekerjaan di atas `de10e8b`, lalu lanjutkan milestone
berikutnya.

## M4.16 - Perbaikan jam booking + filter hari ini di antrean (30 Nov 2026)

- Pilihan **Booked** di `/admin/antrean` menampilkan jam WIB lewat `wibClock`,
  bukan memotong string ISO UTC (`slice(11, 16)`). Booking 13.00 WIB tidak lagi
  tampil sebagai 06.00.
- `listConfirmedVisits(date)` dibatasi ke satu hari WIB. Booking tanggal lain
  tidak lagi muncul di daftar "siap check-in"/pilihan kunjungan.
- `checkInAction` menolak check-in booking yang jadwalnya di masa depan, supaya
  filter UI tidak bisa dilewati lewat request langsung.

Tanpa migrasi. Verifikasi: `npm run check` hijau (330 test / 29 file,
56/56 SQL valid). Catatan: booking hari kemarin yang belum check-in tidak
ditampilkan; tinjau bila klinik butuh jalur check-in terlambat.

## M4.17 - Fase 1 antrean: kartu booking + triase di panel (30 Nov 2026)

Branch `feat/antrean-fase1-triase-panel` (belum di-merge, tanpa migrasi).

- **Kartu statistik ke-2** diganti "Booking belum datang": jumlah kunjungan
  `booked`/`confirmed` yang jadwalnya jatuh pada tanggal WIB hari ini
  (`countPendingBookings` di `src/lib/db/queue.ts`). Bukan lagi `current ? 1 : 0`.
- **Triase pindah ke panel "Sedang dilayani"**: `selectActiveQueueRow`
  (`src/lib/domain/queue.ts`) memilih `in_exam` -> `treatment` -> `triaged`, jadi
  pasien yang baru dipanggil tampil di panel lengkap dengan form tanda vital.
  Tombol form berubah jadi "Simpan tanda vital" (tidak lagi memanggil).
- **Antrean berikutnya** tidak lagi punya blok `<details>` triase. Aksi baris:
  Panggil + Batal; pasien prioritas tetap boleh lompat "Periksa darurat".
- Konsekuensi: pasien `triaged` yang tampil di panel keluar dari daftar antrean;
  pasien `triaged` kedua tetap di daftar dengan tombol Periksa + Batal.

Verifikasi: `npm run typecheck` dan `npm run lint` bersih (2 warning lama di
`portal/tagihan`), `npm run test` 333 test / 29 file hijau. E2E
`visit-to-receipt` disesuaikan ke alur panggil -> triase di panel -> periksa,
tapi belum dijalankan (butuh DB + dev server).

Berikutnya (rencana yang sudah disepakati):

- **Fase 2**: tombol Mulai periksa / Lanjut ke tindakan / Selesai periksa pindah
  ke halaman periksa (`/admin/medis?visit_id=`), antrean berhenti menampilkan
  tombol klinis.
- **Fase 3**: menu Rekam medis (tanpa `visit_id`) jadi arsip semua rekam medis +
  pencarian.
- **Fase 4**: baris layanan non-klinis (grooming/penitipan/rawat inap/vaksin) -
  badge kategori, tanpa triase, tombol pindah ke modulnya dengan prefill;
  kunjungan ditutup dengan alasan "Dipindahkan ke modul ...", tampil di Riwayat.

## M4.18 - Fase 2 antrean: status klinis pindah ke halaman periksa (30 Nov 2026)

Branch `feat/antrean-fase2-halaman-periksa` (dari `feat/antrean-fase1-triase-panel`
`0151b85`, belum di-merge, tanpa migrasi).

- **`antreanTransitions(from, role, priority)`** di `src/lib/domain/queue.ts`:
  saringan `availableTransitions` untuk UI antrean — menyembunyikan `treatment`
  dan lompatan `in_exam` selain dari `checked_in`. Panel DAN baris antrean
  memakainya; server tetap memvalidasi lewat `assertTransition` (3 unit test
  baru di `queue.test.ts`).
- **Tombol klinis pindah ke `/admin/medis?visit_id=`**: `Mulai periksa`
  (triaged → in_exam), `Lanjut ke tindakan` (in_exam → treatment), `Selesai
  periksa` (in_exam/treatment → awaiting_payment) dirender `TransitionForm`
  untuk peran admin/dokter/paramedis. Hanya langkah maju — `treatment → in_exam`
  dan `Batal` tidak ditawarkan di halaman periksa; "Selesai periksa" terakhir
  tetap ada di panel antrean.
- **Link "Buka pemeriksaan"** di panel dan baris antrean berstatus
  triaged/in_exam/treatment, khusus peran klinis. `canTriage` → `canClinical`.
- **`TransitionForm` pindah** ke `src/components/visit-transition-form.tsx`
  dengan prop baru `labels?: Partial<Record<VisitStatus, string>>`, supaya
  halaman medis tidak ikut membundel form check-in.
- `transitionVisitAction` ikut `revalidatePath("/admin/medis")` selain
  `/admin/antrean`; audit log tidak diubah.

Verifikasi: `npm run check` hijau (336 test / 29 file, 56/56 SQL valid; 2 warning
lama di `portal/tagihan`). E2E `visit-to-receipt` disesuaikan (panggil → triase
di panel → buka medis → "Catat" → "Mulai periksa" → assert "Selesai periksa" →
SOAP; langkah "Selesai periksa" terakhir tetap dari panel antrean), tapi belum
dijalankan — butuh DB + dev server.

Berikutnya (lanjutan rencana M4.17):

- **Fase 3**: menu Rekam medis (tanpa `visit_id`) jadi arsip semua rekam medis +
  pencarian.

## M4.19 - Fase 3 antrean: menu Rekam medis jadi arsip (30 Nov 2026)

Branch `feat/antrean-fase3-arsip-medis` (dari Fase 2, tanpa migrasi).

- **`/admin/medis` tanpa `visit_id` = arsip**, bukan lagi daftar antrean hari
  ini: seluruh rekam medis sepanjang waktu, terbaru dulu, 20 baris per halaman
  memakai komponen `Pagination` yang sudah ada (`PAGE_SIZE` + `parsePage`).
- **`listMedicalRecordArchive(query, page)`** di `src/lib/db/medical-records.ts`:
  embed `pets`/`clients`/`staff:author_id`, hitung total, pencarian server-side
  nama hewan atau klien lewat `v_patient_directory` + `sanitizeSearch`
  (PostgREST menolak kolom relasi di dalam logic tree `or`).
- **Setiap baris membuka ruang periksa** `/admin/medis?visit_id=`; tombol
  "Kembali" di ruang periksa menuju arsip.
- **Ruang periksa tidak berubah**: peran tetap `READ_ROLES`
  (admin/dokter/paramedis), RLS `medical_records`/`diagnoses`/`treatments` dan
  alur baca (`getVisitForMedicalRecord`, `listMedicalRecordsByVisit`) tidak
  disentuh.
- **E2E** `visit-to-receipt`: ruang periksa dibuka dari link "Buka pemeriksaan"
  di panel antrean (kunjungan baru belum punya catatan, jadi belum ada di arsip).

Tanpa migrasi: index pencarian belum perlu untuk satu klinik; baca lintas peran
sudah diatur policy 0039. Verifikasi: `npm run check` hijau (336 test / 29 file,
56/56 SQL valid; 2 warning lama di `portal/tagihan`). E2E belum dijalankan
(butuh DB + dev server).

Berikutnya (rencana yang sudah disepakati):

- **Fase 4**: baris layanan non-klinis (grooming/penitipan/rawat inap/vaksin) —
  badge kategori, tanpa triase, tombol pindah ke modulnya dengan prefill;
  kunjungan ditutup dengan alasan "Dipindahkan ke modul ...", tampil di Riwayat.

## M4.20 - Fase 4 antrean: baris layanan non-klinis + pindah modul (30 Nov 2026)

Branch `feat/antrean-fase4-layanan-nonklinis` (worktree sendiri, dari
`feat/antrean-fase1-triase-panel`; Fase 2/3 belum merge). Migrasi `0057`
sudah diterapkan ke Supabase live via MCP (30 Nov 2026).

- **Domain baru** `src/lib/domain/visit-transfer.ts` (+ test 109 baris):
  `serviceModule` kategori → modul, `isClinicalService`, `matchesModule`,
  guard `assertVisitUntouched`/`assertTransferAllowed` (hanya status
  `checked_in` dan nol isi klinis: tanda vital/SOAP/invoice/resep),
  `transferReason`/`isTransferred`, `transferHref`, `matchVaccineProgram`.
- **Baris antrean** (`src/app/admin/antrean/page.tsx`): badge kategori layanan
  di baris & panel, layanan non-klinis tanpa triase, tombol "Pindah ke …" yang
  membuka modul tujuan dengan `visit_id`/`pet_id`/`service_id` (+`kind` untuk
  penitipan), badge "Dipindah" di Riwayat, pencarian ikut `service_name`.
- **Penutupan kunjungan terjadi di modul tujuan** setelah insert berhasil:
  `assertVisitTransferable` (guard, bila kategori cocok modul) → insert →
  `closeTransferredVisit` → `audit_logs` `visit.transfer`. Bila kategori kunjungan
  bukan modul tujuan, `null` dikembalikan → perilaku lama (tautan kunjungan
  untuk invoice) tetap berlaku. Kunjungan jadi `cancelled` +
  `cancellation_reason = "Dipindahkan ke modul <Label>"`.
- **Prefill**: `FormSheet` dapat `defaultOpen`; grooming/vaksinasi/rawat-inap
  membaca `searchParams` dan mengisi form (hewan, layanan, jenis hunian).
  Program vaksin dipetakan heuristik `matchVaccineProgram` (awalan nama
  program, mis. "Vaksin F4" → "Vaksin F4 (Feline)") — tidak ada kolom pemetaan
  service→program; bila tidak cocok, staf memilih manual.
- **Migrasi `0057_queue_service_transfer.sql`**: `grooming_bookings.visit_id`
  (+FK, +index) dan view `v_visit_queue` bertambah `pet_id`, `service_id`,
  `service_name`, `service_category`. Kolom baru di tabel lama → RLS/GRANT tidak
  berubah; alasan penutupan memakai `visits.cancellation_reason` (sudah ada).
- Guard resepsionis terhadap `medical_records` (RLS ketat) ditutup oleh syarat
  status `checked_in`: kunjungan yang sudah punya rekam medis berarti sudah
  `in_exam`+ dan ditolak guard.

Verifikasi: `npm run check` hijau (typecheck, lint 2 warning lama, 347 test /
30 file, `validate:sql` 57/57). Diff ter-track 327+/33- plus domain+test+migrasi
baru. E2E tidak diubah (hanya mengaliri jalur klinis, tidak ada baris berubah);
belum dijalankan (butuh DB + dev server).

Berikutnya: merge Fase 1-4 — **selesai** di `master` (merge `3f3547f`, 30 Nov
2026). Konflik `antrean/page.tsx` diselesaikan: `rowTransitions` berbasis
`antreanTransitions` (Fase 2) lalu menyisakan hanya `cancelled` untuk layanan
non-klinis; tombol "Pindah ke …" (Fase 4) dan "Buka pemeriksaan" (Fase 2) hidup
berdampingan. Verifikasi pasca-merge: `npm run check` hijau (350 test / 30 file,
57/57 SQL valid, 2 warning lama). Migrasi 0057 terverifikasi di live: kolom
`grooming_bookings.visit_id`, index `grooming_bookings_visit_idx`, dan
`v_visit_queue` 17 kolom. E2E belum dijalankan (butuh DB + dev server).
## Repository cleanup (30 Nov 2026)

- [x] Branch khusus `chore/repository-cleanup` dibuat sebelum perubahan.
- [x] Audit struktur, route, konfigurasi, dependency, import, migrasi, dan dokumentasi selesai.
- [x] Sembilan laporan historis dipindahkan ke `docs/archive/`; tidak ada dokumentasi yang dihapus.
- [x] README diperbarui berdasarkan script, env example, route, struktur, Supabase, testing, dan deployment saat ini.
- [x] Tidak ada dependency atau source file yang dihapus: seluruh dependency runtime/tooling yang diaudit masih memiliki penggunaan terverifikasi.
- [x] `npm run check`, `npm run build`, `npm audit --omit=dev`, dan `git diff --check` berhasil. Lint tetap memiliki 2 warning QRIS yang sudah ada sebelumnya.
- [!] E2E belum dijalankan karena memerlukan server dev dan kredensial/data Supabase yang sesuai.

## Pemeriksaan terpisah + retensi audit log (30 Nov 2026)

- Menu baru **Pemeriksaan** (`/admin/pemeriksaan`): daftar pasien hari ini
  status triase / diperiksa / tindakan (admin, dokter, paramedis). Ruang periksa
  pindah ke `/admin/pemeriksaan/[visitId]` dengan desain baru (kepala pasien,
  stepper tahap, tanda vital, alergi). Tombol "Buka pemeriksaan" dihapus dari
  antrean; `/admin/medis?visit_id=` diarahkan ke rute baru; Rekam medis = arsip.
- Audit log: tombol **Unduh CSV** (`/api/admin/audit-log.csv`, tercatat
  `audit.export_csv`), banner di beranda admin 5 hari sebelum tanggal 1.
  Migrasi `0058` (guard append-only + `purge_audit_logs()` + pg_cron harian
  00.05 WIB) — **sudah diterapkan ke live** (dikoreksi M4.28; lihat `docs/MIGRASI-LIVE.md`).
- Bug: berat triase tidak pernah ke `pets.weight_kg`/`pet_weights` (dosis
  pakai berat lama). Migrasi `0059` trigger `vitals_sync_pet_weight` + isi ulang —
  **sudah diterapkan ke live** (dikoreksi M4.28).
- Hapus `src/app/admin/[section]/page.tsx` (placeholder mati).
- `npm run check` hijau (353 test, 59/59 SQL, 2 warning lama). Belum commit.
- Tombol lag: `Button` kini client + `useFormStatus` → tombol submit yang
  diklik langsung berputar & form dinonaktifkan selama aksi server.
- Booking: slot 14 hari dihitung sekali (`listPublicBookedSlotsRange`), pilih
  tanggal/jam di browser (`src/app/booking/picker.tsx`) — klik ~50 ms, 0
  request server (dulu render ulang penuh + 5 query per klik).
- Migrasi `0059` sudah diterapkan ke live (Management API). `0058` belum.
- Hapus `src/app/admin/laporan/print-button.tsx` (tidak dipakai).

## Hasil tes menyeluruh (30 Nov 2026, malam)

Cara tes: 10 spec E2E Playwright (Edge, build produksi lokal), smoke test
semua halaman untuk 5 peran (admin/dokter/resepsionis/paramedis/klien +
tamu), uji link email asli via `generateLink` (daftar, ubah sandi, undangan,
token dipakai ulang, token palsu), advisor keamanan Supabase.

Hasil akhir: 10/10 E2E lolos, semua halaman tanpa error konsol/JS, 354 unit
test, 59/59 SQL valid.

Temuan & perbaikan:
- `/auth/callback` menulis "terverifikasi" walau `verifyOtp` gagal → kini
  `verifikasi-gagal` bila token_hash ditolak. Penyebab kasus user: link dari
  email lama (daftar dua kali, token lama tidak berlaku).
- Login "Email belum diverifikasi" kini punya tombol **Kirim ulang tautan
  verifikasi** (`auth.resend`); pesan daftar menyebut "email yang paling baru".
- Antrean: panel "Sedang dilayani" mendahulukan pasien in_exam sehingga
  pasien berikutnya tidak bisa ditriase. Kini pasien triaged tanpa tanda vital
  didahulukan (`selectActiveQueueRow(rows, vitalsDone)`).
- Putaran dobel di tombol form masuk/daftar/sandi baru dihapus (sudah global).
- E2E basi diperbarui: booking wajib email, peran owner sudah dihapus,
  invoice batal tampil "-", check-in "Booked" hanya booking hari ini (tes
  memakai Walk in), selesai periksa dari ruang periksa.
- Lokal: `BOOKING_RATE_LIMIT_HMAC_SECRET` wajib di `.env.local` untuk
  `next start` (Vercel sudah punya).

Diketahui, tidak dikerjakan: fitur lupa email (tidak diminta), perlindungan
sandi bocor Supabase (hanya paket Pro), WA & QRIS ditunda.
- Lanjutan: halaman `/auth/konfirmasi` (verifikasi lewat tombol, aman dari
  pemindai link), proxy mengalihkan `?token_hash` ke sana; perbaikan axe
  (kontras, tabel keyboard, ARIA); CSP izinkan peta Google; spec
  `tests/e2e/a11y.spec.ts`; `E2E_BROWSER_CHANNEL=msedge`; data uji E2E &
  akun uji tertahan dihapus (`scripts/hapus-data-uji.sql`). Laporan lengkap:
  `docs/LAPORAN-TES-30-NOV-2026.md`. 13/13 E2E, 354 unit test.
- Portal: menu Riwayat digabung ke **Booking** (tombol booking baru,
  "Menunggu persetujuan", riwayat booking + alasan ditolak) lewat RPC
  `my_booking_requests` (migrasi `0060`, sudah di live). `/portal/riwayat`
  dialihkan ke `/portal/booking`.
- Tombol "Kembali" di seluruh web memakai `BackLink`: kembali ke halaman
  sebelumnya di situs ini, cadangan ke halaman yang sesuai (bukan landing).
  Halaman pilih jadwal untuk klien login: logo & Kembali → `/portal/booking`.


## M4.21 - Kasir sederhana: satu tabel, filter periode, pencarian, paginasi (2 Des 2026)

Branch `feat/kasir-sederhana`. Migrasi `0058` diterapkan ke Supabase live via
MCP (2 Des 2026) dan diverifikasi: `v_invoice_summary` 22 kolom (`updated_at`
posisi 22), `reloptions = security_invoker=true`, sample select mengembalikan
`updated_at` invoice.

- **Satu tabel, bukan tiga card.** `/admin/kasir` kini: judul + filter + 3 kartu
  ringkasan + satu tabel berisi dua kelompok (baris pemisah `<td colSpan>`):
  **Kunjungan siap ditagih** (selalu tampil penuh — tidak ikut filter periode,
  supaya kunjungan kemarin yang belum ditagih tidak tersembunyi) lalu
  **Invoice · {periode}**. Kolom: Tagihan/Kunjungan · Hewan & Klien · Total ·
  Sisa · Status · Terakhir diubah · Aksi (kolom "Terbayar" dibuang: redundan
  dengan Total − Sisa). Label status kasir: `draft`/`issued` → "Belum bayar",
  `partial` → "Sebagian", `paid` → "Lunas".
- **Filter periode + pencarian** (`PeriodFilterForm` di `forms.tsx`, GET):
  `?period=day|month|year&value=&q=&page=`; input native `date|month|year`
  berganti tipe ikut pilihan, nilai dipotong `fitPeriodValue` saat berpindah.
  `?date=` lama tetap terbaca. Parameter rusak jatuh ke hari ini (bukan 500).
- **Domain baru** (+test): `periodRange` (rentang WIB `to` eksklusif, menolak
  bulan/tahun tidak valid termasuk artefak tahun `0026`), `fitPeriodValue`,
  `isInvoiceListed` (non-void **dan** — belum lunas kapan pun, **atau** dibuat
  dalam rentang), `sortForCashier` (belum lunas dulu, lalu `updated_at` desc),
  `UNPAID_INVOICE_STATUSES`.
- **DB layer**: `INVOICE_COLUMNS` + `updated_at`; `listInvoiceSummaries`
  menerima `{ range?, statuses?, limit? }` (filter tanggal lama dihapus);
  fungsi baru `listInvoicedVisitIds` (kunjungan aktif yang sudah punya invoice
  non-void — sebelumnya memakai seluruh invoice) ; `listQueueRows(date?)`
  tanpa argumen mengembalikan semua antrean aktif (dipakai kasir).
- **Fetch kasir**: `listQueueRows()` ∪ `listInvoiceSummaries({range})` ∪
  `listInvoiceSummaries({statuses: unpaid})`, digabung+dedupe, difilter domain,
  dicari `q` (no. invoice, antrean, hewan, klien, HP) lalu dipotong
  `PAGE_SIZE` (20) dengan komponen `Pagination` yang sudah ada —
  `hrefForPage` mempertahankan `q`/`period`/`value`. Kartu ringkasan dihitung
  dari seluruh hasil filter (semua halaman), bukan hanya halaman tampil.
- **Migrasi `0063_invoice_updated_at.sql`** (live mencatat `0058`): recreate `v_invoice_summary`
  (definisi persis dari live + `i.updated_at` di posisi terakhir — syarat
  `CREATE OR REPLACE VIEW`). View saja → RLS/GRANT tidak berubah; trigger
  `invoices_set_updated_at` (0005) membuat kolom akurat saat pembayaran.

Verifikasi: `npm run check` hijau (typecheck, lint 0 error / 2 warning lama di
`portal/tagihan`, 358 test / 30 file, `validate:sql` 58/58) dan `npm run build`
sukses (`/admin/kasir` dynamic). Shortcut: daftar invoice dibatasi 500 baris per
query — bila klinik melewati batas itu, pindahkan ke paginasi SQL (`count:exact`
+ `.range()` + kolom pencarian di view). E2E belum dijalankan (butuh dev server +
kredensial).

## M4.22 - Riwayat berat badan: grafik area + tabel (2 Des 2026)

Branch `feat/riwayat-berat-badan`, di-merge ke `master` bersama 8 commit remote
yang tertinggal (Pemeriksaan, retensi audit, booking portal). Migrasi
`0061_pet_weight_history.sql` diterapkan ke Supabase live via MCP dan
diverifikasi: policy insert `pet_weights` mencakup `receptionist`, RPC
`list_pet_weights(uuid)` ada dengan ACL `authenticated`/`service_role`, dan
backfill menambah 6 baris dari `vitals` (total `pet_weights` 2 -> 8). Uji RLS
lewat SQL: staf melihat riwayat + nama pencatat, klien pemilik 2 baris, klien
lain 0 baris. Nomor file menjadi `0061` karena `0059` sudah dipakai trigger
`vitals_sync_pet_weight` di master.

- **Tabel `pet_weights` (0002) akhirnya dipakai.** `src/lib/db/pet-weights.ts`:
  `listPetWeights` (RPC) dan `recordPetWeight` yang hanya menulis bila berat
  berbeda dari penimbangan terakhir (append-only, hindari baris palsu saat edit
  data hewan tanpa mengubah berat).
- **Jalur tulis tersambung:** `insertPet`/`updatePet` menerima `recordedBy`
  (dipanggil dari aksi admin pasien & antrean). Berat dari triase disalin ke
  `pets.weight_kg` + `pet_weights` oleh trigger `0059_vitals_weight_sync`
  (dari master), jadi `insertVitals` tidak lagi menulis manual.
- **UI satu komponen** `src/components/pet-weight-card.tsx`: berat terbaru +
  selisih, terendah/rata-rata, grafik area-line recharts (dynamic import, tanpa
  animasi) dan tabel Tanggal/Waktu/Berat/Diubah oleh, terbaru di atas.
  Dipasang di `/admin/pasien/hewan/[id]` (full) dan `/portal/vaksin/[petId]`
  (`compact`: jam menempel di bawah tanggal, role disembunyikan). Empty state
  mengarahkan ke triase / Ubah data hewan.

Verifikasi: `npm run check` hijau (typecheck, lint 0 error / 2 warning lama,
358 test / 30 file, seluruh migrasi valid). Grafik + tabel dicek di browser
nyata (admin & portal, data Luna 3,60 -> 4,20 -> 4,00 kg) tanpa error console.
E2E belum dijalankan (butuh dev server + kredensial). Shortcut: riwayat dibatasi
100 baris terbaru per hewan - bila perlu rentang penuh, tambahkan paginasi di
RPC. Pratinjau visual statis `preview-berat-badan.html` dibuat terpisah dan
tidak ikut di-commit.

## M4.23 - Kasir: toolbar Notion + pencarian lintas arsip (2 Des 2026)

Branch `feat/kasir-filter-notion`, dibuat dari `master` karena branch
`feat/kasir-sederhana` sudah basi (commit `27ee6e6` sudah ada di master), lalu
di-merge ke `master` (`29d2730`) setelah `npm run build` sukses. Tindak
lanjut critique (24/40) dengan pola Notion: hanya **satu input cari + satu
tombol Filter** yang terlihat; periode baru terbuka di popover.

- **P0 struktural — periode tidak pernah hilang lagi.** `src/app/admin/kasir/href.ts`
  (`kasirHref({q,period,value,page})`) dipakai toolbar dan `hrefForPage`, jadi
  `period`+`value` selalu ditulis (sebelumnya select periode tanpa `name`
  membuat filter bulanan/tahunan tidak pernah terkirim). Ada test kolokasi.
- **Toolbar** (`KasirToolbar` di `forms.tsx`, menggantikan `PeriodFilterForm`):
  input cari live debounce 300 ms lewat `router.replace(..., {scroll:false})`,
  Enter langsung menerapkan, dan form GET tetap jadi fallback tanpa JS. Popover
  berisi chip Harian/Bulanan/Tahunan + input `date|month|year`; keduanya
  auto-apply dan popover tetap terbuka. Reset mengembalikan ke hari ini tanpa
  membuang `q`. Tinggi input/tombol seragam `h-9`. Draft input menempel pada
  nilai URL saat mulai diketik sehingga Back/Forward dan hasil debounce tidak
  saling menimpa (tanpa `useEffect` setState — aturan lint React 19).
  Komponen baru `src/components/ui/popover.tsx` (radix-ui, gaya `dropdown-menu`).
- **Pencarian di SQL, lintas periode.** `InvoiceQuery.search` menerjemahkan
  `q` ke `or=(number,pet_name,client_name,client_phone).ilike` + `queue_number.eq`
  untuk angka, dan `.neq("status","void")` — lepas dari cap periode/arsip.
  `sanitizeSearch` (domain, bertes) membuang `, ( ) % * \` yang merusak sintaks
  PostgREST; q yang hanya berisi sampah dianggap kosong.
- **Kartu jujur.** `Tagihan · {periode}` dan `Sudah dibayar` hanya dari invoice
  dalam rentang; `Belum lunas · semua periode` dari query tunggakan global.
  Helper domain `splitInvoiceRows` (menggantikan `isInvoiceListed`, bertes)
  membagi tabel jadi **Invoice · periode** dan **Tunggakan · belum lunas di luar
  periode** tanpa duplikat dan tanpa void. Saat `q` terisi tabel jadi satu grup
  "seluruh arsip — periode diabaikan"; paginasi lalu mengikuti hasil cari.
  Empty state menawarkan "Bersihkan pencarian" (pertahankan periode) dan
  "Reset filter". Kunjungan siap ditagih tetap tidak ikut filter periode.

Verifikasi: `npm run check` hijau (typecheck, lint 0 error / 2 warning lama,
367 test / 31 file, `validate:sql` 62/62). Uji browser nyata (Playwright +
Edge, admin@klinik.test): popover auto-apply (`period=month|year` muncul di
URL), live search + Enter, invoice lunas lama di luar periode tetap ketemu
(`INV-20261129-0004`) sementara invoice void tidak (`INV-20261130-0006`), Back
mengembalikan isi input, Reset mempertahankan `q`. Shortcut lama tetap: 500
invoice per query; bila terlampaui, pindahkan ke paginasi SQL.

## Rencana pasca-audit (3 Des 2026)

Audit menyeluruh selesai (riwayat sesi, kode, git, DB live) — belum ada kode yang
diubah. Temuan, keputusan yang menunggu, pembagian sesi, dan prompt lanjutan ada di
`docs/RENCANA-PASCA-AUDIT.md`.

## M4.24 — Rekonsiliasi migrasi & merge rekam medis arsip (3 Des 2026)

- [x] Branch `fitur/rekam-medis-versi-arsip` di-merge: ubah rekam medis = versi
  baru + `change_note` wajib (dokter), arsip/pulihkan oleh admin. Halaman
  `/admin/medis` (tab Aktif/Diarsipkan) + `/admin/medis/[id]`.
- [x] Migrasi live `0061_medical_record_amend_archive` → file repo
  `0062_medical_record_amend_archive.sql` (idempotent; kolom + RPC sudah ada di
  live).
- [x] `0058_invoice_updated_at.sql` → `0063_invoice_updated_at.sql` (0058 sudah
  dipakai retensi audit).
- [x] `docs/MIGRASI-LIVE.md` mencatat pemetaan versi live ↔ file, termasuk 3
  migrasi yang ada di live tetapi tidak tercatat di `list_migrations` (retensi
  audit, sinkron berat badan, booking portal).
- Verifikasi: `npm run check` hijau (63/63 SQL valid).
- Berikutnya: Sesi 2 (admin penulis rekam medis) — lihat rencana.

## M4.25 — Admin penulis penuh rekam medis, D1=A (3 Des 2026)

Branch `feat/admin-penulis-rekam-medis` (dari `master` `7c45bf9`). Keputusan D1=A:
admin boleh menulis SOAP, diagnosis, tindakan, resep, dan menyetujui dosis.
Dispense tetap dokter/paramedis. Pengecualian aturan "hanya dokter" dikunci di
`docs/adr/0009-admin-medical-writer.md`.

- [x] Domain: `assertVet`/`assertClinical` (`medical-record.ts`) dan `assertVet`
  resep menerima `admin`; test diperbarui (admin diterima, admin tetap ditolak
  untuk dispense).
- [x] Server Actions `src/app/admin/medis/actions.ts`: guard SOAP/amend, diagnosis,
  resep, item, approval dosis = `vet|admin`; tindakan = `vet|paramedic|admin`;
  dispense tetap `vet|paramedic`.
- [x] UI: `/admin/pemeriksaan/[visitId]` dan `/admin/medis/[id]` memakai
  `MEDICAL_WRITERS`/`TREATMENT_WRITERS`/`DISPENSE_ROLES`; salinan "owner" usang
  dibersihkan.
- [x] Migrasi live `admin_medical_writer` → file `0064_admin_medical_writer.sql`:
  policy insert/update/delete diagnosis, tindakan, resep, item + approver dosis
  menerima admin aktif.
- [x] Migrasi live `mark_superseded_security_definer` → file
  `0065_mark_superseded_security_definer.sql`: memperbaiki bug lama — trigger
  supersede berjalan sebagai pemanggil sehingga UPDATE kena RLS (tidak ada policy
  UPDATE) dan **semua** revisi rekam medis gagal, bukan hanya admin. Guard tetap
  membatasi perubahan ke kolom `superseded_at/by`.
- Verifikasi RLS live dalam transaksi `ROLLBACK`:
  - Admin `2222…`: insert rekam medis → revisi `supersedes_id` → diagnosis →
    tindakan → resep draft → item → setujui dosis = lolos.
  - Klien `6666…`: insert `medical_records`, `diagnoses`, `treatments`,
    `prescriptions`, `prescription_items` = ditolak `42501`.
- `npm run check` hijau: typecheck, lint (2 warning lama di portal/tagihan),
  31 file / 370 test, 65/65 SQL valid.
- `docs/MIGRASI-LIVE.md` diperbarui (0064 & 0065 nama live tanpa prefix).
- Berikutnya: Sesi 3 di `docs/RENCANA-PASCA-AUDIT.md`.

## M4.26 — Lampiran rekam medis, D3 (4 Des 2026)

Branch `feat/lampiran-rekam-medis` dari `master` `7c45bf9`, lalu direkonsiliasi
dengan Sesi 2 (`feat/admin-penulis-rekam-medis`, D1=A). Live sudah punya
migrasi 0064/0065 milik Sesi 2.

- [x] Migrasi `0066_medical_record_attachments.sql`: tabel lampiran FK ke versi
  `medical_records` (`on delete restrict`), RLS + policy baca/insert/arsip,
  guard trigger (tanpa hard delete), bucket privat `medical-attachments`
  (10 MB, PNG/JPEG/WebP/PDF), policy storage per `medical_record_id/...`.
  `0067_medical_record_attachments_acl.sql` mencabut TRUNCATE/REFERENCES/TRIGGER
  dari `authenticated`/`anon` (TRUNCATE melewati RLS).
- [x] Domain `src/lib/domain/medical-record-attachment.ts` + 5 test: MIME,
  ukuran, peran, path `<record_id>/<uuid>.<ext>`, nama file.
- [x] DB layer `src/lib/db/medical-record-attachments.ts`; Server Actions
  `uploadAttachmentAction`, `downloadAttachmentAction` (signed URL 60 dtk,
  tidak pernah `getPublicUrl`), `archiveAttachmentAction`; audit
  `medical_record.attachment_add` / `_archive`.
- [x] UI `src/app/admin/medis/attachments.tsx` dipasang di ruang periksa dan
  arsip rekam medis; unggah hanya versi terbaru yang aktif; arsip admin.
- [x] `next.config.ts`: `serverActions.bodySizeLimit: "12mb"` — default Next 1 MB
  akan menolak file 10 MB.

Verifikasi 4 Des 2026:

| Cek | Hasil |
|---|---|
| Migrasi 0066/0067 live | diterapkan via MCP; RLS aktif, 3 policy tabel, 2 policy storage, bucket privat + limit benar |
| Unggah PDF + PNG (admin) | baris + objek storage dibuat |
| Unggah 2 MB lewat UI | sukses (batas body Server Action terbukti) |
| Signed URL | HTTP 200 |
| URL publik tanpa sesi | HTTP 400 |
| Resepsionis & klien | unggah + insert ditolak RLS |
| Klien baca lampiran | 0 baris |
| delete | ditolak `23001` oleh trigger; API admin juga tanpa GRANT DELETE |
| update non-arsip / arsip kedua | ditolak trigger |
| Arsip admin + audit | berhasil; `medical_record.attachment_archive` tercatat |
| `npm run check` | hijau; 372 test / 32 file, 65/65 SQL valid, 2 warning lama |

Catatan/risiko:

- Lampiran arsip disembunyikan dari daftar; file tetap di storage. Hanya admin
  yang boleh membuka baris arsip, tetapi UI belum punya daftar arsip lampiran.
- Bila insert baris gagal setelah upload, file bisa tertinggal tanpa baris
  (tercatat di log); bucket privat sehingga tidak bisa diakses publik.
- Tipe file dipercaya dari metadata `File.type`; bucket + CHECK membatasi nilai,
  bukan sniffing isi biner.
- Data uji sudah dibersihkan: 0 baris lampiran, 0 objek storage. Tiga audit uji
  tetap ada (append-only).

## M4.27 — Booking terikat akun + Kabar rawat inap, D5/D4 (4 Des 2026)

Branch `feat/booking-klien-kabar` dari `master` `af1f451` (rekonsiliasi Sesi 2+3).
Keputusan D5 hibrida dan D4=A.

- [x] **D5** Migrasi `0068_booking_client_link.sql` (live `booking_client_link`):
  `booking_requests.client_id` (FK `clients`, `on delete set null`) + indeks
  parsial. `create_booking` mengisi `client_id` dari `auth.uid()` lewat
  `client_users`, bukan dari argumen; pengunjung anonim tetap `null`.
  `my_booking_requests` memakai FK `client_id` untuk data baru, dengan email/nomor
  sebagai cadangan baris lama. `confirm_booking` memakai `client_id` booking bila
  ada, jadi tidak membuat klien ganda.
- [x] Server Action booking memakai client sesi saat cookie auth ada
  (`hasAuthCookie`), client anonim tetap memakai `getSupabasePublicClient`.
- [x] **D4=A Kabar**: `/portal/kabar` read-only dari `boarding_stays` aktif +
  `boarding_logs` (RLS `owns_pet`), tanpa chat dan tanpa migrasi. Item nav portal
  "Kabar", tautan dari beranda portal, dan klaim landing diperbaiki menjadi
  "Kabar harian tersedia di portal klien".
- [x] E2E `portal.spec.ts` diperluas: halaman booking mendeteksi sesi klien
  ("Data kamu dan hewanmu sudah terisi dari akun"), halaman Kabar tampil, dan
  IDOR kartu vaksin hewan klien lain tetap tertutup.

Verifikasi 4 Des 2026:

| Cek | Hasil |
|---|---|
| Migrasi `0068` live | diterapkan via MCP; kolom `client_id` + indeks parsial ada |
| Booking sesi klien (transaksi ROLLBACK) | `client_id` terisi benar; `my_booking_requests` mengembalikan 1 baris |
| Konfirmasi booking terikat (ROLLBACK) | visit & pet memakai `client_id` yang sama; tidak ada klien baru |
| Booking anonim (ROLLBACK) | `client_id` tetap `null` |
| RLS Kabar (ROLLBACK) | klien membaca hunian/log miliknya, 0 baris milik klien lain |
| `npm run check` | hijau; 375 test / 32 file, 68/68 SQL valid, 2 warning lama |
| `npm run build` | sukses |
| E2E `portal.spec.ts` | 1 passed (Edge) |

Catatan/risiko:

- Booking yang dibuat dari portal tetap harus dikonfirmasi staf; `client_id`
  hanya menautkan permintaan, belum membuat kunjungan.
- Kabar menampilkan hunian `active` saja; riwayat setelah pulang belum punya
  halaman (bisa ditambah tanpa migrasi).
- E2E spec lain belum dijalankan ulang di sesi ini (dijadwalkan Sesi 6).

## M4.28 — Pengaturan → landing + dokumentasi, Sesi 5 (4 Des 2026)

Branch `feat/pengaturan-landing-docs` dari `master` `6987761`.

- [x] `src/lib/clinic-info.ts` memetakan `name`, `tagline`, dan `opening_hours`
  dari `clinic_settings`; `openingHourLines()` menggabungkan hari berurutan
  ("Senin - Sabtu · 09.00 - 16.00") dan memakai jam bawaan bila DB kosong.
- [x] Landing `src/app/page.tsx`: nama klinik di header/footer, tagline di hero,
  jam buka di hero + blok "Jam buka" dari DB; alamat/peta/WA/sosmed tetap.
  Label sosial yang tidak dikenal diabaikan (ikon hanya untuk platform yang ada
  di `BrandIcon`).
- [x] Root layout `generateMetadata()` memakai nama/tagline dari DB dan
  `favicon_url` / `app_icon_url` untuk ikon bila diisi.
- [x] `docs/ALUR-FITUR.md` dibuat (alur per fitur untuk pengguna);
  `docs/ALUR-APLIKASI.md` dipindah ke `docs/archive/`; tautan README diperbarui.
- [x] Klaim basi `PROGRESS.md` dikoreksi: Pengaturan/Pegawai sudah DB-backed,
  beranda admin data asli, booking portal terikat akun, retensi audit + sinkron
  berat sudah live.
- [x] Test `src/lib/clinic-info.test.ts` untuk pengelompokan jam dan pemetaan
  profil (termasuk fallback nama/tagline dan label sosial tak dikenal).

Verifikasi 4 Des 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 379 test / 33 file, 68/68 SQL valid, 2 warning lama |
| `npm run build` | sukses |
| Smoke landing 390px / 1440px | nama & tagline dari DB tampil; jam "Senin - Sabtu 09.00 - 16.00", Minggu Tutup; 0 overflow horizontal; 0 error konsol |

Catatan/risiko:

- Bila `opening_hours` di Pengaturan hanya berisi sebagian hari, hari yang tidak
  diisi tampil "Tutup"; isi ketujuh hari agar tampilan lengkap.
- simple-icons v16 tidak mengekspor ikon LinkedIn, jadi label "LinkedIn" belum
  punya ikon di landing; platform lain (IG/TikTok/Facebook/YouTube/X) tampil.

## M4.29 — Sisa medium Sesi 6: D6=B, tour, foto profil, audit login (4 Des 2026)

Branch `feat/sisa-medium-d6` dari `master` `45c7a6a`. Semua item rencana
`docs/RENCANA-PASCA-AUDIT.md` §Sesi 6.

- [x] **D6=B billing non-klinis** — migrasi `0069` (live
  `billing_non_clinical_profile_login_audit`): `visits.transferred_to` + komentar,
  `v_visit_queue` menyembunyikan kunjungan yang sedang dipindah, dan
  `clients.photo_path`. `visit-status` mengizinkan `checked_in → awaiting_payment`;
  `assertTransferCompletion` menolak modul yang mencoba menutup kunjungan yang
  bukan `checked_in`. Grooming selesai, vaksin diberikan, dan rawat inap pulang
  memanggil `completeTransferredVisit` (audit `visit.transfer`), sehingga
  kunjungan masuk antrean bayar dan invoice memakai jalur kunjungan lama.
- [x] **`paid → completed`** — `completeVisitAction` di Kasir menutup kunjungan
  yang invoice + kunjungannya sudah lunas; tombol "Selesaikan kunjungan" hanya
  tampil pada kondisi itu dan menulis audit.
- [x] **Product tour staf** — `src/components/staff-tour.tsx`: 5 langkah
  (beranda, antrean, pasien, kasir, pengaturan), spotlight, lewati/kembali,
  localStorage per pengguna `klinik-tour-v1:<userId>`, tombol ulang di sidebar,
  dan hormat `prefers-reduced-motion`. Tanpa dependency baru. Hanya membuka
  otomatis di `/admin`, bukan di halaman lain.
- [x] **Foto profil klien & hewan** — bucket privat `profile-photos` (5 MB,
  JPEG/PNG/WebP), policy baca/insert/update staf, path stabil
  `clients/<uuid>` / `pets/<uuid>` dengan upsert. `patients.ts` mengembalikan
  `photo_path` + signed URL 5 menit; form unggah di detail klien/hewan (semua
  staf, audit `client.photo_update` / `pet.photo_update`). Validasi tipe/ukuran
  di `src/lib/domain/profile-photo.ts`.
- [x] **Audit login gagal** — RPC `log_failed_login(email)` security-definer
  (belum ada sesi saat gagal), dipanggil `login-form.tsx` setelah pesan error;
  entri `auth.login_failed`, `actor_role='anon'`, `entity_type='auth'`, email
  di-lowercase dan dibatasi 254 karakter.

Verifikasi 4 Des 2026:

| Cek | Hasil |
|---|---|
| Migrasi `0069` live | diterapkan via MCP; kolom, view, bucket privat 5 MB, 3 policy storage, dan ACL RPC terverifikasi |
| `npm run check` | hijau; 384 test / 34 file, 69/69 file SQL valid, 2 warning lama |
| `npm run build` | sukses |
| E2E penuh (10 spec) | 13 test passed, 0 gagal (Edge, `next dev`) |

Catatan/risiko:

- E2E `visit-to-receipt` butuh tiga hal di `.env.local`: `next dev` (mode
  produksi menolak booking tanpa header IP proxy), `BOOKING_RATE_LIMIT_HMAC_SECRET`,
  dan site key Turnstile uji `1x00000000000000000000AA` selama secret asli belum
  diisi. Tanpa itu booking berhenti di verifikasi keamanan/limiter.
- Kunjungan yang `transferred_to` terisi tidak muncul di antrean klinis maupun
  dashboard sampai modul menutupnya; bila modul gagal menutup, kunjungan
  menggantung dan perlu dibuka manual lewat DB.
- Foto lama tidak dihapus saat diganti (upsert menimpa path yang sama, jadi
  hanya satu objek per entitas).
- `paid → completed` hanya tersedia dari halaman Kasir, bukan dari daftar
  riwayat; tombol muncul setelah invoice dan kunjungan lunas.

## M4.30 — Gate go-live, Sesi 7 (4 Des 2026)

Branch `feat/go-live-gate` dari `master` `37799ee`. **Gate belum ditutup**:
seluruh item kode/repo selesai, sisa 12 item adalah tindakan manual di
Supabase/Vercel, UAT, dan tanda tangan SOP.

File baru/diubah:

- `docs/GO-LIVE-M4.3.md` — papan gate 15 item, hasil verifikasi live, langkah
  manual A–G, query monitoring + ambang alert, prosedur backup/restore,
  keputusan rate limit, rollback, dan sign-off.
- `docs/UAT-GO-LIVE.md` — 84 kasus UAT per peran (A–L) + tabel hasil/bug/sign-off.
- `docs/SOP-OPERASIONAL.md` — SOP peran, buka/tutup, kasir, stok, rekam medis,
  pembayaran, WA, alert, backup/DR, deploy, privasi, training.
- `vercel.json` — `regions: ["sin1"]` (ap-southeast-1).
- `README.md`, `docs/RENCANA-PASCA-AUDIT.md` — tautan dan status Sesi 7.
- `src/app/booking/picker.tsx` — slot terisi memakai `text-muted-foreground/50`
  (kontras 1.96) → opasitas dihapus. Ditemukan E2E `a11y.spec.ts`.

Verifikasi 4 Des 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 384 test / 34 file, 69/69 SQL valid, 2 warning lama |
| `npm run build` | sukses (error `Date.now()` prerender `/portal` sudah dikenal) |
| E2E (Edge, `next dev`) | 13/13 lulus setelah perbaikan kontras |
| Live | 65 migrasi (terakhir `0069`), 0 tabel RLS mati, 3 bucket sesuai |
| Cron live | **hanya** `purge-audit-logs`; `enqueue-daily-notifications` tidak ada |
| Outbox live | 7 `pending` lama (29 Nov) — data uji, worker belum jalan |
| Kunjungan uji | 20 baris, 0 `transferred_to` |

Temuan/risiko:

- Cron `enqueue-daily-notifications` hilang di live meski ada di `0049`.
  Tambahkan lewat SQL manual (`GO-LIVE-M4.3.md` §3.D), bukan migrasi baru.
- Free plan: tanpa backup otomatis dan backup DB tidak mencakup Storage.
  Rekomendasi: upgrade Pro atau `supabase db dump` terjadwal + backup bucket
  terpisah.
- E2E membuat data di DB live (klien `E2E ...`, booking, kunjungan); bersihkan
  dengan `scripts/hapus-data-uji.sql` sebelum cutover.
- `.env.local` masih memakai site key Turnstile uji dan `TURNSTILE_SECRET_KEY`
  kosong — hanya untuk dev/E2E.

Sisa item manual (tidak bisa dikerjakan agen): SMTP + Confirm email, leaked
password (Pro), Turnstile key asli + env Vercel, secret limiter/trusted proxy
produksi, worker WA, cron aktif, monitoring + penerima alert, backup/restore
drill, UAT penuh, SOP sign-off, cutover data. Checklist di
`docs/GO-LIVE-M4.3.md` §1.

## M4.31 — Verifikasi go-live, Sesi 8 (4 Des 2026)

Branch `feat/go-live-gate` (`9271400`). Gate **belum ditutup**, tetapi item
region dan cron sudah terverifikasi. Sisa 21 kasus UAT butuh manusia/worker/Pro.

File baru/diubah:

- `src/app/api/admin/laporan/pendapatan.csv/route.ts` — ekspor CSV pindah dari
  `data:` URI di browser ke route server yang menulis audit
  `report.revenue.export` dan menolak non-admin (BUG-01 UAT I6).
- `src/app/admin/laporan/page.tsx` — tautan CSV memakai route baru.
- `src/lib/domain/audit.ts` — label aksi `report.revenue.export`.
- `tests/e2e/laporan.spec.ts` — cek CSV 200 + `text/csv` + nama file.
- `docs/UAT-GO-LIVE.md` — hasil 63/84 lulus otomatis, 21 blocked, bug BUG-01.
- `docs/GO-LIVE-M4.3.md` — papan gate, §2.1 hasil Sesi 8, §3.D/§3.G status.

Verifikasi 4 Des 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 384 test / 34 file, 69/69 SQL valid, 2 warning lama |
| `npm run build` | sukses; 42 route (termasuk CSV baru) |
| E2E `laporan.spec.ts` (Edge) | 1/1 lulus, termasuk unduh CSV |
| Region produksi | `X-Vercel-Id: sin1::iad1::…` — `sin1` terverifikasi |
| Confirm email | `mailer_autoconfirm=false`; SMTP kustom belum terverifikasi |
| Turnstile | site key asli ada di bundle produksi; secret belum terverifikasi |
| Cron | `enqueue-daily-notifications` jobid 3 aktif; RPC idempotent (8 lalu 0) |
| UAT SQL | limiter call ke-4 `false`; delete rekam medis/update ledger/audit ditolak `23001`; overpayment `23514`; parsial 40.000→`partial`, 60.000→`paid`; pending payment tidak dihitung |
| Audit login gagal | RPC diuji dalam rollback → `auth.login_failed`, email lowercase |
| Bersih-bersih | E2E 0 baris, outbox 0; sisa 11 klien/18 kunjungan = seed + uji manual lama |

Risiko/sisa:

- 21 kasus UAT blocked: SMTP/email nyata, Turnstile secret, logout/parameter
  manual, arsip rekam medis & lampiran, signed URL, foto profil, Pengaturan,
  CRUD pegawai, worker WA, retry/dead-letter, mobile 390 px, backup/restore.
- Data uji manual lama (nama `test`/`nera`/`bbt`/`oni`/`dono`/`ger`/`SUNSTONE`,
  akun email pribadi) **tidak** dihapus karena skrip hanya menarget awalan
  `E2E`; owner perlu memutuskan sebelum cutover.
- Akun seed staf masih aktif; identitas klinik masih placeholder.
- Backup/restore drill tidak dapat dijalankan (tanpa Pro/password DB/Docker).

## M4.32 — Verifikasi go-live, Sesi 9 (4 Des 2026)

Branch `feat/go-live-gate`. Gate **belum ditutup**; 69/84 kasus UAT kini
terverifikasi otomatis, sisa 15 butuh manusia/worker/Pro. Data produksi sudah
bersih.

File baru/diubah:

- `tests/e2e/uat-auth-mobile.spec.ts` — 4 tes UAT: login paramedis (A1),
  pengalihan peran (A2), logout (A5), anti-loop `/masuk` (A7), plus cek scroll
  390 px (K4).
- `tests/e2e/visit-to-receipt.spec.ts` — menulis diagnosis + tindakan setelah
  SOAP; menutup D1 lewat audit live.
- `docs/UAT-GO-LIVE.md` — hasil Sesi 9, checkbox A1/A2/A5/A7/D1/K4, ringkasan
  69/0/15.
- `docs/GO-LIVE-M4.3.md` — papan gate Sesi 9, §2.2, status cutover §3.G.
- `docs/SOP-OPERASIONAL.md` — catatan bahwa tombol backup di web tidak bisa
  membuat backup penuh.

Verifikasi 4 Des 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 384 test / 34 file, 69/69 SQL valid, 2 warning lama |
| `npm run build` | sukses; 42 route termasuk CSV |
| E2E (Edge, `next dev`) | 17/17 lulus (~230 s) |
| UAT ditutup | A1, A2, A5, A7, D1, K4 |
| Audit live | `treatment.create=1`, `diagnosis.create=2`, `medical_record.create=7` |
| Data dibersihkan | 8 klien uji manual + 3 klien E2E + seluruh turunannya dihapus |
| Sisa produksi | 3 klien (`Muhammad Ilham`x2, `SUNSTONE`), 1 hewan, 2 kunjungan, 2 booking nyata, 0 invoice/pembayaran/outbox |
| Audit | 505 baris, sengaja dipertahankan |

Risiko/sisa:

- 15 kasus UAT blocked: SMTP/email nyata (A6), Turnstile produksi (B1),
  arsip rekam medis & lampiran (D4/D13), signed URL (D11), grafik berat &
  foto profil (H2/H7), Pengaturan/aset/CRUD pegawai (J1-J3), worker + retry
  (J6/J7), backup/restore (L1-L4).
- Akun seed staf masih aktif; identitas klinik masih placeholder; menunggu
  daftar staf nyata dari owner.
- Produksi sudah memuat 30d1eb4 lewat master `5c9da8b` (deploy READY,
  `klinik-hewan-blue.vercel.app`): CSV membalas 403 (bukan 404), region sin1.
- Backup/restore drill belum bisa dijalankan (Free plan, tanpa password DB /
  Docker). Tombol backup web bukan solusi; lihat SOP §9.

Rencana yang ditunda (ingatkan owner):

- **Backup (Free, Pro ditolak owner)**: `pg_dump` terjadwal dari PC + salinan
  bucket; simpan off-site terenkripsi. Tanpa Docker pakai `pg_dump` langsung.
  Butuh connection string DB. Tombol backup web bukan solusi.

## M4.33 — Uji SMTP & opsi worker (4 Des 2026)

- Uji signup ke inbox sementara → HTTP 500. Log auth `2026-12-04T14:36:45Z`:
  `534 "5.7.9 Please log in with your web browser..." - gsmtp`. SMTP kustom
  terpasang tetapi server Google menolak login pengirim. Tidak ada user/client
  uji tersisa. A6 tetap blocked sampai App Password/provider diganti.
- Opsi worker WA: (a) jalankan `wa-worker` yang ada di PC/mini PC/Raspberry Pi
  atau VPS free; (b) gateway HTTP (Fonnte/Wablas) + dispatcher terjadwal;
  (c) WABA resmi Meta. Supabase Free tidak bisa menyimpan sesi WhatsApp Web
  persisten.
- Backup Free: `pg_dump` terjadwal + salinan bucket; tanpa Docker pakai
  `pg_dump` langsung. Butuh connection string DB; belum dijalankan.

## M4.34 — Perbaikan tour & onboarding klien (5 Des 2026)

- Mesin tour generik `src/components/product-tour.tsx`: target discroll ke area
  terlihat sebelum diukur (memperbaiki grup Pengaturan yang tersembunyi di
  sidebar), elemen `display:none` diabaikan, dan kartu bisa ditempatkan di atas
  bottom nav.
- `staff-tour.tsx` memakai mesin generik. Di HP, langkah menyorot tombol
  hamburger lalu menjelaskan isi menu (sidebar tidak dirender saat sheet tutup).
- `client-tour.tsx` baru: 5 langkah portal (kunjungan berikutnya, hewan saya,
  navigasi, tagihan, kabar), storage key terpisah, tombol putar ulang di header
  portal. Kartu mobile di atas bottom nav.
- Tanpa migrasi/RLS. Verifikasi `npm run check` hijau (384 test, 69/69 SQL,
  2 warning lama).

## M4.35 — Redesain laporan pendapatan (5 Des 2026)

- Halaman `/admin/laporan` kini satu sumber data lewat `getRevenueView`
  (`src/lib/db/revenue.ts` + `src/lib/domain/revenue-view.ts`), dipakai halaman,
  CSV, dan PDF sehingga pencarian/filter/total identik.
- Default **Bulanan**; mode Harian/Bulanan/Tahunan lewat popover filter, dengan
  pencarian live ber-debounce yang hanya menyaring periode terpilih. Chip hanya
  muncul saat filter benar-benar aktif, di bawah baris pencarian.
- Grafik tren menjadi area chart (Recharts) dengan sumbu ringkas; dua donut
  berdampingan: pendapatan per layanan (rupiah) dan pemakaian obat dari item
  resep invoice (jumlah). Kartu "Pendapatan per dokter" dihapus, filternya tetap.
- CSV menambah kolom Layanan/Dokter dan menghormati `q`. PDF A4 kini memuat
  ringkasan, area chart, dua donut vektor, tabel multi-halaman, dan nomor
  halaman; matematika grafik di `src/lib/pdf/report-charts.ts` + test.
- Tanpa migrasi, tanpa dependency baru. `npm run check` hijau (407 test / 37
  file, 69/69 SQL, 2 warning lama). E2E `tests/e2e/laporan.spec.ts` lulus.

## M4.36 — Redesain Jadwal + inbox booking ke Antrean (5 Des 2026)

Branch `feat/redesain-jadwal` di worktree terpisah. Perubahan UI saja, tanpa migrasi.

- `/admin/jadwal` ditulis ulang: tab **Jadwal praktik** / **Libur & cuti**,
  ringkasan hari ini, grid dokter × hari Senin–Minggu (kolom hari ini disorot),
  daftar per hari untuk layar kecil, kartu jadwal nonaktif, daftar libur mendatang.
- Permintaan booking pindah dari Jadwal ke `/admin/antrean`: strip peringatan +
  sheet "Tinjau permintaan" berisi kartu permintaan dan form keputusan.
  `decideBookingAction` dan `DecisionForm` pindah ke modul Antrean.
- Bagian "Keputusan terakhir" dihapus; riwayatnya sudah ada di Audit log.
- Review UX: tombol **Nonaktifkan** shift dikembalikan (ikon di sel grid desktop,
  teks di daftar HP); kartu "Perlu perhatian" di `/admin` kini menaut ke Antrean;
  test E2E `visit-to-receipt.spec.ts` memakai sheet Antrean + atribut
  `data-booking-reference`.

Verifikasi 5 Des 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 407 test / 37 file, 69/69 SQL valid, 2 warning lama |
| Visual dev (`npm run dev -- --port 3005`) | 1440 px + 390 px: praktik, libur, antrean; tanpa overflow horizontal, tanpa error konsol |
| Data uji | 1 booking pending disisipkan untuk screenshot lalu dihapus kembali |

Catatan:

- Booking pending hanya terlihat oleh admin/resepsionis (bukan dokter).
- Sheet keputusan belum menutup otomatis setelah simpan (isu lama, bukan regresi).
- E2E `visit-to-receipt.spec.ts` sudah disesuaikan tetapi belum dijalankan ulang
  (butuh data live); jalankan sebelum rilis bila alur booking ingin diverifikasi.

## M4.37 — Tour dinamis per peran & callout info klinik (5 Des 2026)

Tanpa migrasi/RLS. Kartu tour kini mencari ruang di sekitar target, bukan
selalu di bawah tengah.

- `src/lib/domain/tour-placement.ts` (+ test): pilih sisi kanan/atas/bawah/kiri
  yang muat dan tidak menimpa target; fallback memakai ruang terbesar.
- `product-tour.tsx`: posisi fixed dihitung dari rect target, ukuran kartu
  diukur ulang, sheet menu HP dibuka lewat event, langkah tanpa target bisa
  dilewati, dan tour ditutup bila pengguna berpindah halaman. Langkah yang
  menunggu konten memakai penanda `data-tour-loading` pada skeleton admin/portal.
- `staff-tour.tsx`: langkah per peran (admin/dokter/resepsionis/paramedis)
  menyorot item menu asli. Key naik ke `klinik-tour-v3:`.
- `app-sidebar.tsx` + `admin-topbar.tsx`: `data-tour` per item dan listener
  `klinik-tour:sidebar` untuk membuka/menutup sheet. Saat tur aktif sheet
  memakai `modal={false}` dan menolak dismiss dari luar agar kartu bisa diklik.
- `client-tour.tsx`: langkah per item nav portal (Booking, Kabar, Tagihan,
  Akun), kartu otomatis di atas bottom nav. Key `klinik-tour-client-v2:`.
- `clinic-profile.ts`: `clinicProfileStatus` + test. Dashboard admin menampilkan
  callout "Lengkapi informasi klinik" (nama/alamat/kontak/jam buka) dan tour
  admin memakai callout itu sebagai langkah pertama.

Verifikasi 5 Des 2026:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 415 test / 38 file, 69/69 SQL valid, 2 warning lama |
| `npm run build` | sukses; 42 route |
| Playwright HP 390×844 | admin 7 langkah (callout + 6 menu) & klien 6 langkah; sheet menu terbuka; tidak ada target tertutup kartu; tanpa page error |
| Playwright desktop 1280×900 | kartu di kanan sidebar, tidak menimpa item menu |

Sudah diuji headless Edge; tetap uji perangkat fisik 390×844 dan 360×640
sebelum rilis.

## M4.38 — Nama tampilan item invoice & akses Kasir semua staf (6 Des 2026)

- Migrasi `0070_invoice_item_label.sql` menerapkan kolom `invoice_items.label`
  (nullable, 2–160 karakter). `description` tetap nama asli untuk farmasi dan
  laporan; `label` hanya nama tampilan di struk, detail Kasir, dan portal.
  `0071_invoice_item_label_lock.sql` mengunci baris invoice saat rename agar
  pembayaran pertama tidak menyelip di antara cek dan update.
- RPC `public.rename_invoice_item(uuid, text)` security-definer: semua staf aktif
  boleh mengganti `label` selama invoice belum menerima pembayaran pertama,
  menulis audit `invoice.item_relabel`, dan tidak menyentuh stok. Harga/jumlah
  tetap hanya untuk admin/resepsionis; policy tulis tidak berubah.
- `invoices_read`, `invoice_items_read`, dan `payments_read` diperluas ke semua
  staf aktif. Dokter/paramedis bisa membuka Kasir, detail, dan struk; tombol
  pembayaran, void, tambah item, dan ubah harga tetap kasir.
- Domain: `invoiceItemLabelSchema` + `invoiceItemDisplayName`; form label
  `InvoiceItemLabelEditor`; nav Kasir untuk semua staf; label audit baru.
- Test domain label + nav diperbarui. `npm run check` hijau (419 test / 38 file,
  71/71 SQL valid, 2 warning lama).

Verifikasi 6 Des 2026:

| Cek | Hasil |
|---|---|
| Migrasi 0070 live | kolom + CHECK, 3 policy read, RPC security definer, execute authenticated saja |
| Migrasi 0071 live | RPC rename mengunci invoice; hak execute tetap authenticated saja |
| Rename sebagai dokter | `label` berubah, `description` tetap; audit 1 baris; total/status/stock tidak berubah |
| Rename invoice sudah dibayar | ditolak `23001` dengan pesan sebelum pembayaran pertama |
| Rename oleh non-staf | ditolak `42501` |
| Baca sebagai dokter vs non-staf | 2 invoice / 2 item / 1 pembayaran vs 0 baris |
| Stok | `stock_movements` tetap 0; rename hanya kosmetik |

Catatan: label kosong mengembalikan item ke nama asli. Detail Kasir menampilkan
nama asli kecil di bawah label agar staf tetap tahu sumber item.

## M4.39 — Invoice manual & penjualan obat dari Kasir (6 Des 2026)

- Migrasi `0072_manual_invoice_drug_sale.sql`: RPC `create_manual_invoice`
  membuat invoice `visit_id = null` dari satu hewan, nomor `INV-YYYYMMDD-NNNN`
  lewat `invoice_number_seq`, status `issued`, dan audit `invoice.create`.
- RPC `list_sellable_drugs` (khusus kasir) mengembalikan obat aktif dengan stok
  belum kedaluwarsa. RPC `sell_drug_for_invoice` menambah item `ref_type = 'drug'`,
  memotong stok FEFO lewat `stock_movements` `type = 'out'`, dan menulis audit
  `invoice.item_add` dalam satu transaksi.
- Hapus item lewat RPC `remove_invoice_item`: item obat mengembalikan stok batch
  asal lewat `stock_movements` `type = 'return'`, lalu menghapus item dan menulis
  audit `invoice.item_remove`.
- Penjaga DB: jumlah/nama asli item obat terkunci, hapus langsung saat stok masih
  terpotong ditolak, void invoice yang masih berisi item obat ditolak, dan insert
  langsung `ref_type = 'drug'` diblokir policy (hanya RPC security-definer).
- UI Kasir: tombol **Invoice manual** dengan picker hewan, sheet **Jual obat**
  (obat, jumlah, harga) di detail invoice, jumlah item obat read-only, dan label
  "Invoice manual" di daftar/detail. Laporan pendapatan menghitung item `drug`
  sebagai pemakaian obat.
- `npm run check` hijau: 421 test / 38 file, 72/72 SQL valid, 2 warning lama.
  `npm run build` sukses (42 route).

Verifikasi 6 Des 2026 (transaksi live, lalu rollback):

| Cek | Hasil |
|---|---|
| Migrasi 0072 live | 4 RPC security-definer + 2 trigger + policy insert; execute hanya `authenticated` |
| Resepsionis buat invoice manual | `visit_id` null, status `issued`, total 0 |
| Jual 5 obat | stok 20 → 15, total invoice 50.000, audit 1 baris |
| Hapus item obat | stok kembali 20, total 0, audit 1 baris |
| Hapus/ubah jumlah item obat langsung | ditolak `23001` |
| Void invoice berisi obat | ditolak `23001` |
| Dokter buat invoice manual / lihat daftar obat jual | ditolak `42501` |

Catatan: database live belum punya batch/stok obat di luar transaksi uji, jadi
sheet **Jual obat** baru menampilkan pilihan setelah stok diterima di Farmasi.

Verifikasi klik UI 6 Des 2026 (Edge, `next dev`, admin):

| Langkah | Hasil |
|---|---|
| Farmasi → Terima stok (Amoxicillin, 5 batch) | 18 tablet masuk; batch `AMX-2026-01…05`, exp 2028-12-31, harga Rp 5.000 |
| Kasir → Invoice manual → pilih hewan | `INV-20261206-00NN`, `visit_id` null, total 0, label "Invoice manual" |
| Jual obat 2 × Rp 15.000 | item "Obat: Amoxicillin", "Obat · stok dipotong", total Rp 30.000, stok −2 |
| Hapus item obat | item hilang, total 0, stok batch kembali (siklus 2 unit net nol) |
| Batalkan invoice | badge "Dibatalkan", tombol bayar/void hilang |
| `npm run check` | hijau; 421 test / 38 file, 72/72 SQL valid, 2 warning lama |
| `npm run build` | sukses; 42 route |

Invoice uji manual (4 baris, 0 item) sudah dihapus dari DB; audit append-only
tetap tersimpan. Stok Amoxicillin 18 tablet sengaja dipertahankan sebagai stok
awal Farmasi.

Catatan UX kecil: pesan sukses void tidak tampil karena tombol void ikut
hilang saat invoice berubah `void`; konfirmasinya adalah badge status
"Dibatalkan" dan hilangnya kontrol pembayaran.

## M4.40 — Edit inline item invoice (6 Des 2026)

- Nama, harga, dan jumlah item kini diubah **langsung di teks tabel** invoice:
  klik teks → input kecil + simpan/batal (Enter simpan, Escape batal). Kolom
  "Ubah" beserta field terpisah dihapus; kolom "Aksi" hanya berisi tombol hapus.
- Nama item: semua staf (selama invoice belum dibayar). Harga & jumlah: kasir
  (`admin`/`receptionist`). Jumlah item obat tetap terkunci karena stok sudah
  dipotong; hapus item untuk mengembalikan stok.
- Server action tidak berubah: `renameInvoiceItemAction` dan
  `updateInvoiceItemAction` tetap dipakai; nilai pasangan (mis. `quantity` saat
  ubah harga) dikirim lewat hidden field. Kegagalan validasi menampilkan pesan
  di bawah sel dan editor dibuka lagi.
- Verifikasi klik UI (Edge, `next dev`, admin): ubah nama → harga Rp 75.000 →
  jumlah 2 (subtotal Rp 150.000) → Escape membatalkan → jumlah 0 ditolak server
  dengan pesan → hapus item → void. Lulus.
- `npm run check` hijau (421 test / 38 file, 72/72 SQL, 2 warning lama);
  `npm run build` sukses (42 route). Invoice uji sudah dihapus dari DB.

## M4.41 — Pencarian hewan di check-in antrean (6 Des 2026)

- `Pilih hewan` pada form walk-in bukan lagi `<select>` panjang: tombol membuka
  popover berisi kotak cari + daftar hasil. Cocokkan nama hewan, nama pemilik,
  atau digit no HP pemilik (08… maupun 62… sama-sama cocok).
- Hasil dibatasi 50 baris dengan catatan "persempit pencarian"; opsi
  "＋ Tambah hewan baru / lainnya…" tetap ada di bawah daftar.
- Komponen lokal `PetPicker` di `src/app/admin/antrean/forms.tsx`; `pet_id`
  tetap dikirim lewat hidden input, validasi server tidak berubah.
- `npm run check` hijau (421 test / 38 file, 72/72 SQL, 2 warning lama).

## M4.42 — Satu komponen pencarian live untuk semua daftar (6 Des 2026)

- Komponen baru `src/components/search-field.tsx` (`SearchField`): mengetik
  langsung memperbarui URL dengan debounce 300 ms, Enter menerapkan segera,
  tombol **X** mengosongkan kata kunci. Tanpa JS tetap jalan sebagai form GET.
- Dipasang di: Klien, Hewan, Arsip rekam medis (+`arsip`), Antrean-berikutnya
  (+`status`), dan toolbar Kasir (+`period`,`value`) serta Laporan
  (+`mode`, periode, `service`, `doctor`). Tombol "Cari" dan link "Reset" di
  halaman Klien/Hewan dihapus; X menggantikannya.
- Duplikasi di `KasirToolbar` dan `LaporanToolbar` dihapus (draft + timer +
  commitSearch); keduanya kini hanya mengurus filter periode.
- Halaman pindah pakai `router.replace(..., { scroll: false })` sehingga Enter,
  Back/Forward, dan tautan yang dibagikan tetap konsisten.
- `npm run check` hijau (421 test / 38 file, 72/72 SQL, 2 warning lama);
  `npm run build` sukses (42 route).

## M4.43 — Stok menipis di "Perlu perhatian" beranda (6 Des 2026)

- `AttentionPanel` (`src/app/admin/page.tsx`) menambah baris "N obat stok
  menipis" untuk peran admin/dokter/paramedis (receptionist tidak melihat,
  karena tidak punya akses farmasi). Detail: nama obat pertama + jumlah lainnya.
- Memakai `listDrugStock()` + `stockLevel()` yang sudah ada; tidak ada query
  atau logika stok baru. Tautan ke `/admin/farmasi`.
- Kartu rawat inap: angka besar Isolasi kini terpakai, hint jumlah tersedia;
  grid statistik 2 kolom di mobile.
- `npm run check` hijau (421 test / 38 file, 72/72 SQL, 2 warning lama).

## M4.44 — Tombol ubah/arsip hemat ruang di mobile (6 Des 2026)

- Di layar < `sm`, tombol "Ubah" (ikon pensil) dan "Arsipkan" (ikon tempat
  sampah) tampil ikon saja; mulai `sm` teks tampil lagi. Berlaku di daftar
  hewan, klien, pegawai, dan detail klien.
- `FormSheet` menerima prop `iconOnlyOnMobile`; `ConfirmSubmit` menerima
  `label` untuk `aria-label`/`title` saat teks disembunyikan.
- `npm run check` hijau (421 test / 38 file, 2 warning lama).

## M4.45 — Lampiran hanya saat kunjungan aktif atau saat Ubah (6 Des 2026)

- Halaman baca (`/admin/medis/[id]` dan sheet riwayat hewan) tidak lagi
  menampilkan form unggah; hanya daftar, unduh, dan arsip.
- Ruang Pemeriksaan hanya bisa unggah saat kunjungan `triaged`/`in_exam`/
  `treatment` (`canAttachDuringVisit`); action server ikut menolak setelahnya.
- Form **Ubah** (versi baru) punya input lampiran opsional; file menempel ke
  versi baru. Validasi ukuran total 10 MB agar aman dari batas body 12 MB.
- `insertMedicalRecord` menerima `id` opsional untuk path storage versi baru.
- `npm run check` hijau (422 test / 38 file, 2 warning lama).

## M4.46 — Integritas identitas & nomor rekam medis (6 Des 2026)

- `0073`: nomor WhatsApp klien unik hanya di antara klien aktif, nama hewan
  unik per klien aktif, nomor dinormalisasi ke `62…` oleh trigger database.
  Nomor/nama milik baris arsip boleh dipakai ulang; indeks parsial menjaga
  keduanya.
- Signup mandiri dan `confirm_booking` hanya mencocokkan klien aktif. Nomor
  klien arsip tidak diklaim otomatis; staf memulihkan klien atau menautkan akun.
- `link_client_portal` boleh memindahkan tautan dari klien arsip ke klien aktif
  baru. Klien arsip bisa dipulihkan dari tab **Diarsipkan** di
  `/admin/pasien/klien`; pemulihan menolak nomor yang sudah dipakai klien aktif
  lain dan ikut memulihkan hewan yang diarsipkan bersamaan. Audit
  `client.restore`.
- `0074`: nomor rekam medis per kunjungan `RM-YYYYMMDD-####` terbit saat rekam
  medis pertama disimpan. Revisi memakai nomor kunjungan yang sama. Nomor
  tampil di ruang periksa, riwayat hewan, dan arsip rekam medis.
- Form check-in antrean menutup sheet setelah berhasil. Walk-in yang mengulang
  nama hewan memakai hewan yang sudah ada; hewan/klien baru dengan data arsip
  tidak lagi bentrok.
- Verifikasi SQL live (rollback): normalisasi nomor, indeks unik aktif, nama
  hewan kembar, reuse baris arsip, nomor RM stabil antar rekam, konfirmasi
  booking memilih klien aktif, dan pemindahan tautan portal. Tidak ada baris uji
  tersisa.
- `npm run check` hijau (422 test / 38 file, 74/74 SQL, 2 warning lama).

## M4.47 — Alur Krelos bagian Aren (16 Des 2026)

- `0075`: `clinic_settings.service_colors` + view `v_agenda`. Beranda staf jadi
  kalender minggu (HP: strip 7 hari). Warna per kategori layanan diatur di
  Pengaturan > Layanan & tarif. Kotak garis = booking, timbul + "!" = di klinik,
  ceklis = selesai, bendera = rawat inap.
- `0076`: `visits.reception_note`. Halaman kunjungan `/admin/pemeriksaan/[id]`
  ditulis ulang: kartu hewan warna layanan, alur Booking → Diperiksa → Selesai
  (Mulai/Selesai lewat `visit-flow.ts` + `canTransition`), tab Periksa/Riwayat,
  berat/suhu cepat, catatan, lampiran, pesan resepsionis. Tab Keranjang menunggu
  komponen Ikhwan.
- Booking lanjutan dari halaman kunjungan (status `confirmed`, ikut pengingat
  WA H-1), audit `visit.follow_up`.
- `0077`: `clinic_settings.payment_instructions`. Invoice ringkas 58/80 mm dan
  A4, judul INVOICE/STRUK, tombol Bayar di halaman invoice, metode Debit/Kartu.
- Ctrl K dihapus. Baris "Kasir" yang salah di struk dihapus.
- Landing: gaya lebih lembut (Fredoka/Nunito khusus landing, sudut bulat,
  kartu layanan pastel).
- Data demo klien (notes `DATA DEMO`) 14 Des — 16 Jan; hapus dengan
  `docs/hapus-data-demo.sql`.
- `npm run check` hijau (435 test, 2 warning lama).

## M4.48 — Mobile admin di atas alur Krelos (16 Des 2026)

Perbaikan mobile 10 Des disalin ke atas `ui/alur-krelos` setelah history repo
ditulis ulang 13 Des (lokal lama disimpan di branch `backup/lokal-10des`; master
lokal tidak dipakai lagi). Aren hanya mengubah 4 dari 22 file itu, jadi 18 file
disalin utuh dan 4 digabung manual.

- Kartu HP (tabel tetap di `lg`/`md`): audit log, batch farmasi, laporan, kasir
  (invoice + kunjungan siap ditagih, termasuk tunggakan di luar periode), daftar
  hewan, daftar klien.
- Tabel sempit: item invoice `text-[13px] sm:text-sm` + `pr-2 sm:pr-4`, kolom
  Subtotal disembunyikan < `sm`; riwayat berat menyembunyikan Waktu dan "Diubah
  oleh" < `sm` (isinya pindah ke sel berat); tab periode `medis/forms` jadi
  `flex-wrap`.
- Target sentuh: tombol ikon `ConfirmSubmit`/`FormSheet` minimal 44×44 di < `sm`.
- Tur HP: `tour-placement.ts` menempelkan kartu ke tepi layar < 640 px (target
  kolom kiri → tepi bawah, target di bawah 55% → tepi atas) + test baru.
- Arsip hewan pindah ke header detail (ikon di < `sm`); nomor RM tanpa prefix
  `RM-` di detail hewan dan ruang periksa.
- E2E: 4 spec disesuaikan (sapaan portal, "Hewan saya", arsip di detail,
  check-in lewat pencarian hewan).
- `npm run check` hijau (437 test / 40 file). E2E belum dijalankan ulang.

## M4.49 — Keranjang pasien & klien cepat bagian Ikhwan (16 Des 2026)

- `0080`: tabel `visit_cart_items` (RLS: baca semua staf, tulis admin/dokter/
  paramedis selama kunjungan `triaged`/`in_exam`/`treatment`). Keranjang bukan
  invoice; stok tidak berubah di sini (obat tetap lewat resep + dispense).
- `0081`: `app.create_invoice_from_visit` menyalin isi keranjang menjadi
  `invoice_items` (description + label) lalu mengosongkan keranjang, satu
  transaksi — kunjungan yang hanya punya item keranjang tetap bisa ditagih.
- Tab **Keranjang** di `/admin/pemeriksaan/[id]`: tambah layanan/obat/vaksin
  dari katalog (harga terisi otomatis) atau ketik nama + harga manual, opsi
  **Gratiskan (Rp 0)**, hapus item, total sementara. Audit `cart.add` /
  `cart.remove`. Setelah invoice dibuat kasir, form keranjang diganti catatan.
- Klien baru cepat: satu kolom **Hewan** ("Moza, Mocha, Mochi" → tiga kartu
  hewan, default kucing, detail menyusul lewat Ubah). Nomor WA dinormalkan ke
  `62…` saat kolom ditinggalkan. Audit `client.create` menyertakan nama hewan.
- `npm run check` hijau (442 test / 41 file, 79/79 SQL).

## M4.50 � Perbaikan keranjang & klien cepat Ikhwan (17 Des 2026, branch feat/ikhwan-krelos-perbaikan)

Branch dari master 9db34a0. Migrasi 0080/0081 tidak diubah (append-only).
Koreksi atas M4.49: klaim "kunjungan hanya-keranjang tetap bisa ditagih"
ternyata salah � loop keranjang 0081 tidak menaikkan v_items/v_sort.

- `0082`: perbaiki loop keranjang (item_count & sort_order benar); item obat
  keranjang (ref_type drug) memotong stok FEFO via stock_movements saat
  invoice dibuat � stok kurang = seluruh transaksi gagal, keranjang utuh.
  GRANT eksplisit visit_cart_items + revoke TRUNCATE anon/authenticated.
  Uji live rollback: hanya-keranjang -> invoice 2 item + stok -2; qty 999
  melebihi stok -> ditolak, 0 invoice bocor, keranjang utuh.
- `0083`: clients.email & booking_requests.email boleh NULL (placeholder
  lama -> NULL); create_booking menerima email kosong (wajib valid bila
  diisi); link_client_portal mengisi email NULL dari akun portal.
  confirm_booking tidak berubah. Uji live rollback: booking anonim tanpa
  email -> klien NULL; string kosong tetap ditolak check constraint.
- `0084`: drugs.sell_price (bigint >= 0, nullable). Form "Harga jual" di
  Farmasi (guard farmasi + audit drug.sell_price). Katalog keranjang obat
  memakai sell_price sebagai isian awal (bukan lagi unit_cost); dokter/staf
  tetap bisa mengubah harga di keranjang (edit inline baru, audit
  cart.update) dan kasir bisa mengubah harga item obat di tagihan.
- `0085`: jendela keranjang = checked_in/triaged/in_exam/treatment/
  awaiting_payment selama belum ada invoice aktif (helper security definer
  app.visit_has_active_invoice untuk RLS; guard sama di server action).
  Uji live rollback: vet insert di checked_in OK; setelah invoice ditolak
  42501; resepsionis tetap ditolak.
- Aplikasi: email kosong -> NULL di ownerSchema & bookingRequestSchema
  (hapus placeholder.local); pembuatan klien+hewan: gagal di tengah ->
  pemilik diarsipkan (bisa coba lagi), audit pet.create per hewan;
  hint kebiri di catatan hewan; label keranjang tampil + badge Gratis;
  form keranjang reset setelah tambah berhasil; server memvalidasi
  referensi katalog & memakai nama katalog kanonis.
- Keputusan sesi ini: email klien/booking publik opsional; obat keranjang
  harga jual default + stok FEFO + harga tetap bisa diubah; kebiri di
  catatan; nama satu kolom cukup (test nama 1 kata); keranjang sejak
  check-in s/d sebelum tagihan oleh admin/dokter/paramedis.
- Verifikasi: npm run check hijau (450 test / 41 file, 83/83 SQL);
  E2E baru keranjang.spec.ts lolos di build produksi (klien cepat tanpa
  email -> 2 hewan, keranjang manual+label+edit harga+gratis -> invoice,
  keranjang terkunci setelah invoice). Suite E2E penuh di build produksi:
  15 lolos, 3 gagal di luar cakupan branch ini (a11y kontras /admin,
  heading Selamat di uat-auth-mobile, Turnstile booking publik di mode
  produksi) � tidak ada file terkait yang disentuh branch ini.
  Catatan: visit-to-receipt.spec.ts masih memakai label lama
  "Mulai periksa"/"Selesai periksa" padahal UI sekarang "Mulai"/"Selesai"
  (visit-flow.ts) � perlu disesuaikan pemilik alur kunjungan.

## M4.51 — Revisi dashboard, booking, lampiran, keranjang, layanan (19 Des 2026)

Branch `feat/revisi-dashboard`, basis `master` @ `56f638a`. Enam sesi
dikerjakan paralel di worktree masing-masing, lalu digabung berurutan:
S1 (`e70f252`), S2 (`1a9a7c5`), S3 (`96cb632`), S6 (`8eac0bf` + `6e58b79`),
S4 (`c83fa5f`), S5 (`c2912f1`). Tidak ada push; worktree sesi dibiarkan bersih.

- [x] **S1 dashboard satu URL** — `/admin` tidak lagi memakai `?tgl=`;
  pindah tanggal/minggu memakai state `AgendaWeek`, scroll tidak reset, dan
  refresh kembali ke minggu berjalan.
- [x] **S2 booking side sheet** — alur tanggal → jam → dokter → pasien →
  layanan → keluhan; booking baru langsung `confirmed` dan masuk kalender.
- [x] **S3 detail booking** — klik booking membuka detail; ubah jadwal dan
  batal memakai action yang sama; prefill edit memakai nama karena
  `AgendaRow` belum membawa ID.
- [x] **S4 lampiran preview** — `attachmentLinksAction` membuat dua signed URL
  (view + download, 300 detik); sheet menampilkan PDF/gambar dengan tombol
  **Lihat**, **Unduh**, dan **Tutup**. Guard admin/dokter/paramedis; arsip
  tetap admin-only.
- [x] **S5 keranjang** — satu field nama item (katalog atau manual), warning
  stok obat, tombol **Buat invoice** / **Lihat invoice** di tab Keranjang.
  Pembuatan invoice oleh semua staf; pembayaran/void tetap admin/resepsionis.
  Migrasi `0087` memperluas role RPC menjadi admin/resepsionis/dokter/paramedis.
- [x] **S6 layanan** — layanan yang belum dipakai bisa dihapus; yang sudah
  dipakai grooming ditolak dengan pesan jelas; nonaktifkan tetap bekerja.
  FK grooming `ON DELETE SET NULL` tidak diubah, jadi pre-check tetap penting.

Migrasi live:

- `0086_patient_directory_email` — `v_patient_directory` menambah
  `client_email`; wajib agar `/admin` dan direktori pasien tidak gagal.
- `0087_invoice_creator_roles` — `app.create_invoice_from_visit` mengizinkan
  semua staf aktif; fungsi live terverifikasi.

Verifikasi:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 454 test, 85/85 SQL valid; 0 error, 3 warning (1 baru `<img>` S4, 2 lama portal) |
| `npm run build` | sukses; 43 halaman/route, termasuk `/admin`, `/admin/medis`, `/admin/kasir` |
| Migrasi live | 84 entri; `0086`/`0087` terpasang dan terverifikasi |
| Git | `feat/revisi-dashboard` bersih; semua branch sesi sudah digabung |

Catatan/risiko:

- Uji klik manual (dashboard satu URL, booking, preview lampiran, keranjang,
  hapus layanan) belum dijalankan pada sesi ini; perlu staf login di browser.
- Signed URL S4 hanya 300 detik; jika sheet terbuka terlalu lama, klik
  **Lihat** lagi. Preview PDF di iOS/Safari belum punya fallback tab baru.
- Warning stok S5 mencegah tambah item; edit quantity obat tidak dicek di
  server action, tetapi RPC invoice tetap menolak stok kurang. Resepsionis
  membuat invoice dari `/admin/kasir`, bukan dari tab Keranjang yang hanya
  dibuka admin/dokter/paramedis.
- S6 masih punya celah balapan kecil antara pre-check dan DELETE karena FK
  grooming memakai `ON DELETE SET NULL`.
- E2E `keranjang.spec.ts` masih memakai field `#cart_label` dan label lama;
  perlu disesuaikan bila suite E2E dijalankan ulang.
- Belum di-push. Merge ke `master` dilakukan setelah QA ini.

## M4.52 — Guard booking lampau & header dashboard (19 Des 2026)

Branch `fix/dashboard-booking-guard` dari `master` @ `22168f8`.

- Klik tanggal yang sudah lewat tidak lagi membuka side sheet booking; muncul
  peringatan inline dan tombol **Tutup**. Server tetap memakai
  `assertBookableDate` dan `blockPastSlots`.
- Tombol **Hari ini** sekarang selalu tampil di HP; sebelumnya disembunyikan
  `sm:inline-flex`.
- Judul dashboard berubah dari rentang minggu menjadi tanggal hari ini,
  contoh `19 Desember 2026`.
- E2E baru `tests/e2e/agenda-booking-guard.spec.ts`: viewport HP, judul tanggal,
  tombol Hari ini, klik minggu lalu, dan peringatan booking lampau.

Verifikasi:

| Cek | Hasil |
|---|---|
| `npm run check` | hijau; 454 test, 85/85 SQL valid; 0 error, 3 warning lama |
| `npm run build` | sukses |
| E2E `agenda-booking-guard.spec.ts` | 1/1 lulus |
