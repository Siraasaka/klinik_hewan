# Rencana: Pengaturan Klinik + Manajemen Akun Pegawai

Status: **rencana, belum dieksekusi**
Basis kode: `feat/m2-operasional` @ `840e8b2`
Tanggal: 27 Nov 2026

---

## 0. Keputusan yang sudah disepakati

| Hal | Keputusan |
|---|---|
| Profil klinik | Dikelola dari Pengaturan, termasuk gambar landing, favicon, icon aplikasi |
| Sumber data landing | Database, bukan `src/lib/clinic-info.ts` |
| Manajemen pegawai | Menu **terpisah** (`/admin/pegawai`), bukan tab di Pengaturan |
| Siapa yang boleh buat akun | Hanya **admin**, dengan pilihan jenis peran |
| Penyimpanan gambar | Supabase Storage (bucket) |
| Template WA | Disambungkan ke worker (bukan hanya tabel hiasan) |
| Owner vs admin | Digabung: wewenang sama, UI menyebut "Admin" (lihat §4.6) |
| Sosmed | IG, TikTok, LinkedIn, WA; admin bisa menambah platform lain |
| Foto landing | Satu foto di slot hero "Foto menyusul" (≈470×370 px desktop) |
| Bucket | Tiga: aset klinik (publik), foto profil (publik), lampiran medis (privat) |

---

## 1. Peta menu akhir

```
/admin/pengaturan     owner, admin     (sekarang "segera")
/admin/pegawai        owner, admin     (menu baru)
```

- `src/lib/nav.ts`: hapus `soon: true` dari Pengaturan, tambah item "Pegawai" di grup Manajemen.
- `src/app/admin/[section]/page.tsx`: entri `pengaturan` dihapus dari daftar placeholder.
- Route nyata `src/app/admin/pengaturan/page.tsx` otomatis menang atas `[section]`.

Tab di dalam Pengaturan memakai `?tab=` (tanpa route baru per tab):

```
?tab=profil    -> identitas, kontak, jam buka, sosmed, aset gambar
?tab=layanan   -> layanan + tarif (riwayat harga)
?tab=template  -> template pesan WhatsApp
?tab=lanjutan  -> kandang, program vaksin (fase 2)
```

---

## 2. Bagian A — Profil klinik & aset

### 2.1 Migrasi `0037_clinic_profile.sql`

```sql
alter table public.clinic_settings
  add column maps_url            text,
  add column whatsapp            text,
  add column opening_hours       jsonb not null default '[]'::jsonb,
  add column socials             jsonb not null default '[]'::jsonb,
  add column landing_photo_path  text,
  add column favicon_path        text,
  add column app_icon_path       text;

-- satu baris saja (kalau belum ada)
alter table public.clinic_settings
  add constraint clinic_settings_single_row check (id = 1);
```

`logo_path`, `receipt_footer`, `tax_percent` sudah ada.

Bentuk `opening_hours` (array, satu entri per hari):

```json
[{ "day": 1, "open": "09:00", "close": "21:00" }, { "day": 0, "closed": true }]
```

Bentuk `socials` — platform bebas, bukan enum, supaya admin bisa menambah
platform baru tanpa migrasi:

```json
[{ "label": "Instagram", "url": "https://instagram.com/klinikhewan" },
 { "label": "TikTok",    "url": "https://tiktok.com/@klinikhewan" },
 { "label": "LinkedIn",  "url": "https://linkedin.com/company/klinikhewan" }]
```

Ikon dipetakan dari `label` untuk platform yang dikenal (instagram, tiktok,
linkedin, facebook, youtube, x, whatsapp); label lain memakai ikon tautan biasa.
Validasi `url` wajib `https://`. WhatsApp juga punya kolom sendiri (`whatsapp`)
untuk tombol melayang; tautan `wa.me` di daftar sosmed boleh ada, tidak masalah.

Divalidasi di aplikasi, bukan CHECK constraint — lebih mudah memberi pesan error.

### 2.2 Domain murni: `src/lib/domain/clinic.ts`

Pindahkan tipe `ClinicInfo`, `SocialLink`, `SocialPlatform` dari `clinic-info.ts` ke sini, plus:

- `normalizePhone(input)` → `62…` (buang spasi, `+`, `0` di depan)
- `validateOpeningHours(value)` → array bersih atau error
- `validateSocialUrl(url)` → hanya `https://`
- `isOpenNow(hours, nowWib)` → dipakai landing ("Buka sekarang" / "Tutup")
- `formatOpeningHours(hours)` → teks untuk landing

Semua dengan test, termasuk jalur gagal (jam terbalik, hari ganda, URL `javascript:`).

### 2.3 Akses data: `src/lib/db/settings.ts` (baru)

- `getClinicProfile()` — baris lengkap untuk form admin
- `getPublicClinicInfo()` — bentuk sama dengan `ClinicInfo` lama + `openingHours`, `photoUrl`, `logoUrl`
- `updateClinicProfile(input)` — update + tulis `audit_logs` (`entity: clinic_settings`)
- `getAssetUrl(path)` — gabung dengan `NEXT_PUBLIC_SUPABASE_URL/storage/v1/object/public/clinic-assets/`

### 2.4 Landing membaca DB

`src/app/page.tsx` (server component):

- `const clinic = await getPublicClinicInfo()` menggantikan `CLINIC_INFO`.
- Alamat, WhatsApp, peta, jam buka, sosmed, footer semua dari `clinic`.
- Foto hero: `clinic.photoUrl` — kalau `null`, tetap kotak "Foto menyusul".
- Peta tetap pakai embed `google.com/maps?q=<alamat>`; tombol "Buka di Maps" pakai `clinic.mapsUrl` bila ada.
- `src/lib/clinic-info.ts` **dihapus**.

Karena landing memakai cookie/DB, halaman jadi dinamis. `export const instant = false` bila perlu (pola yang sudah dipakai halaman lain).

### 2.5 Bucket Storage

Migrasi yang sama:

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clinic-assets', 'clinic-assets', true, 2097152,
        array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy clinic_assets_read on storage.objects
  for select using (bucket_id = 'clinic-assets');

create policy clinic_assets_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'clinic-assets'
              and public.app.has_role(array['owner','admin']));

create policy clinic_assets_update on storage.objects
  for update to authenticated
  using (bucket_id = 'clinic-assets'
         and public.app.has_role(array['owner','admin']));

create policy clinic_assets_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'clinic-assets'
         and public.app.has_role(array['owner','admin']));
```

SVG dan ICO sengaja tidak diizinkan: SVG dapat memuat script dan menjadi
vektor stored XSS saat disajikan dari domain aplikasi. Saat endpoint unggah
dibuat, server wajib memeriksa magic bytes dan menolak berkas yang bukan
PNG/JPEG/WebP, bukan hanya percaya MIME dari klien.

Konvensi path:

```
logo/<uuid>.<ext>
landing/<uuid>.<ext>
branding/favicon-<uuid>.<ext>
branding/app-icon-<uuid>.<ext>
```

Upload dilakukan di server action (bukan dari browser) supaya bisa memvalidasi
tipe & ukuran dan menulis audit log. Nama file baru = UUID, file lama dihapus
setelah update berhasil.

**Batas ukuran aset klinik:** 2 MB. Foto landing yang diunggah sebaiknya
≥ 1200×900 (slot hero ± 470×370 di desktop, rasio ≈ 1.27:1), ditampilkan dengan
`object-cover` supaya tidak gepeng. Badge ikon kucing/anjing/hati yang melayang
di atas frame tetap dipertahankan.

Dua bucket lain (foto profil owner/pet dan lampiran rekam medis) dibahas di §6.1
karena butuh tabel dan kebijakan sendiri.

`next.config.ts`: tambah `images.remotePatterns` untuk host Supabase (`/storage/v1/object/public/**`) supaya bisa pakai `next/image`.

### 2.6 Favicon & icon aplikasi

`src/app/layout.tsx`: ganti `export const metadata` menjadi:

```ts
export async function generateMetadata(): Promise<Metadata> {
  const clinic = await getPublicClinicInfo();
  return {
    title: { ... },            // tetap seperti sekarang, name dari clinic
    description: ...,
    icons: {
      icon: clinic.faviconUrl ?? "/favicon.ico",
      apple: clinic.appIconUrl ?? "/apple-icon.png",
    },
  };
}
```

Kalau DB kosong / Supabase belum dikonfigurasi, jatuh ke file statis yang sekarang — build tetap jalan tanpa env.

### 2.7 Form admin

`src/app/admin/pengaturan/profil-form.tsx` (client) + `actions.ts` (server):

- Field: nama, tagline, alamat, telepon, WhatsApp, email, link Maps, jam buka per hari, sosmed (tambah/hapus baris), footer struk, logo, foto landing, favicon, app icon.
- Upload: satu `<input type="file">` per aset, preview setelah tersimpan.
- Tombol simpan per section supaya tidak mengirim 15 field sekaligus.

---

## 3. Bagian B — Layanan & tarif

Menutup temuan "Rp 0 / Belum bertarif": `service_prices` sudah dipakai saat membuat invoice, jadi cukup UI + validasi.

### 3.1 Data

- `services`: `code` (unik), `name`, `category`, `duration_minutes`, `active`, `description`
- `service_prices`: `service_id`, `price` (bigint), `valid_from`, `valid_to`

Aturan tarif:

1. "Ubah tarif" = **baris baru**, bukan UPDATE harga lama.
2. Kalau sudah ada baris dengan `valid_from = hari ini` → baris itu yang diubah (koreksi di hari yang sama).
3. Baris terbuka sebelumnya ditutup (`valid_to = hari ini − 1`).
4. Invoice lama aman: `invoice_items.unit_price` adalah salinan saat transaksi.

### 3.2 Validasi (`src/lib/domain/service.ts`)

- `parseRupiahInput("150.000")` → `150000n` (bigint, tanpa float)
- harga `>= 0`, integer
- `duration_minutes` 1–480
- `code` unik, huruf kecil/angka/dash
- tanggal `valid_from` tidak di masa lalu saat menambah tarif baru
- test jalur gagal: harga desimal, harga negatif, kode ganda, durasi 0

### 3.3 UI

- Tabel layanan: kode, nama, kategori, durasi, tarif berlaku, status.
- Aksi: tambah layanan, ubah nama/durasi, nonaktifkan, atur tarif.
- Riwayat tarif ditampilkan di panel samping (read-only).
- Peringatan bila layanan aktif tanpa tarif berlaku — daftar ini juga dipakai untuk mencari "Rp 0" di kasir.

---

## 4. Bagian C — Manajemen akun pegawai

Menu terpisah `/admin/pegawai`. Bukan tab Pengaturan.

### 4.1 Prasyarat: email di tabel `staff`

`staff` belum punya kolom email (email hanya di `auth.users`). Tanpa itu daftar pegawai tidak bisa menampilkan email di bawah RLS.

Migrasi `0039_staff_email.sql`:

```sql
alter table public.staff add column email text;
update public.staff s set email = u.email from auth.users u where u.id = s.id;
create unique index staff_email_key on public.staff (lower(email));
```

`email` diisi saat membuat akun dan saat backfill; tidak diedit lewat UI v1.

### 4.2 Admin client (service role)

`src/lib/supabase/admin.ts` (baru):

```ts
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function getSupabaseAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}
```

Aturan: hanya diimpor dari server action. Key tidak pernah dikirim ke client. `.env.example` sudah punya `SUPABASE_SERVICE_ROLE_KEY`.

### 4.3 Alur buat akun (server action `createStaffAction`)

1. `requireStaff()` → wajib peran **admin** (lihat keputusan terbuka #1 soal owner).
2. Validasi: `full_name`, `email`, `role` ∈ {vet, receptionist, paramedic, admin}, `title` wajib untuk vet.
3. Tolak kalau email sudah dipakai (`staff.email`) atau `auth.admin.listUsers` menemukan user dengan email itu.
4. Buat password sementara acak 16 karakter di server.
5. `auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, role } })`.
6. `insert into staff (id, email, full_name, role, title, phone)`.
7. Kalau langkah 6 gagal → `auth.admin.deleteUser(id)` (kompensasi), kembalikan error.
8. Tulis `audit_logs` (`entity: staff`, `action: create`) — **tanpa** password.
9. Kembalikan password sementara ke UI, tampil **sekali** dengan tombol salin.

Password sementara dipilih daripada email undangan karena SMTP Supabase masih kena rate limit (lihat catatan gotcha repo).

### 4.4 Aksi lain

| Aksi | Perilaku |
|---|---|
| Nonaktifkan | `staff.active = false` + audit. Tidak menghapus user/auth. |
| Aktifkan kembali | `staff.active = true`. |
| Ubah nama/gelar/telepon | UPDATE + audit. |
| Ubah peran | UPDATE + audit; tidak boleh mengubah peran sendiri. |
| Reset password | v1: tombol "buat password sementara baru" (`auth.admin.updateUserById`) dan tampilkan sekali. |
| Hapus | **tidak ada** (data historis FK ke `staff.id`). |

Guard:

- Tidak bisa menonaktifkan / menurunkan peran akun sendiri.
- Tidak bisa membuat peran `owner`.
- Tidak bisa membuat `admin` baru? **boleh** — sesuai permintaan, admin adalah pembuat akun.
- Rate limit sederhana: maksimal 10 akun baru per jam per admin (tabel `booking_rate_limit_buckets` tidak cocok; cukup hitung di `audit_logs`).

### 4.5 UI

- Tabel: nama, gelar, email, peran, status, dibuat.
- Header: tombol "Tambah pegawai" → dialog: jenis pegawai (radio: Dokter / Resepsionis / Paramedis / Admin), nama, email, telepon, gelar (muncul hanya untuk dokter).
- Setelah sukses: kartu berisi email + password sementara + tombol salin + peringatan "tampil sekali".
- Baris aksi: Nonaktifkan, Ubah.

### 4.6 Menggabungkan owner dan admin

**Kondisi sekarang.** Di seluruh kode, `owner` dan `admin` selalu dipakai
berpasangan (`/admin/laporan`, jadwal, kasir-void, nav Manajemen, RLS). Tidak ada
satu pun tempat yang membedakan wewenang keduanya. Bedanya hanya label di UI dan
fakta bahwa `owner` hanya dibuat lewat seed.

**Rekomendasi: gabung tanpa menghapus nilai `owner`.**

1. Tambah satu konstanta di `src/lib/nav.ts`:

```ts
export const MANAGEMENT_ROLES = ["owner", "admin"] as const satisfies readonly StaffRole[];
export function isManagement(role: StaffRole) {
  return role === "owner" || role === "admin";
}
```

2. Ganti 20+ array literal `["owner","admin", …]` yang berulang dengan konstanta
   tersebut (atau tetap, karena hasilnya sama — penggabungan ini soal UI).
3. Label UI: `STAFF_ROLE_LABEL.owner = "Admin"`. Pemilik klinik tetap punya baris
   `owner` di DB agar seed dan histori audit tidak berubah, tetapi tidak ada menu
   atau tombol yang hanya untuk salah satunya.
4. Menu Pengaturan dan Pegawai: keduanya boleh dibuka owner maupun admin.
5. Tidak perlu migrasi data, tidak perlu mengubah CHECK constraint, tidak perlu
   mengubah `app.has_role` di SQL.

**Konsekuensi (sudah diputuskan):** policy baca `medical_records` diperluas ke
`owner` dan `admin` supaya manajemen bisa melihat isi rekam medis — lihat §6.2.
Tulis tetap dokter saja.

### 4.7 Alternatif pembuatan akun: undangan lewat email

Alur `inviteUserByEmail` (belum dipakai di v1):

1. Admin mengisi email → server action memanggil
   `supabase.auth.admin.inviteUserByEmail(email, { redirectTo: SITE_URL + "/auth/undang" })`.
2. Supabase mengirim email berisi tautan dengan token undangan.
3. Pegawai klik tautan → mendarat di `/auth/undang` → aplikasi memanggil
   `verifyOtp({ token_hash, type: "invite" })` (atau menukar `code` dengan sesi).
4. Halaman itu meminta password baru → `supabase.auth.updateUser({ password })`.
5. Baris `staff` dibuat saat admin mengundang (dengan `active = true`) atau saat
   undangan diterima; pilih salah satu agar tidak ada akun auth tanpa baris staff.

Kebutuhan tambahan: SMTP sendiri (SMTP bawaan Supabase cepat kena rate limit),
satu route `/auth/undang`, dan template email. Karena itu v1 memakai password
sementara yang ditampilkan sekali; undangan email masuk daftar v1.5 setelah SMTP
dipasang.

---

## 5. Bagian D — Worker WhatsApp & penyambungan template

### 5.1 Cara kerja worker (yang sekarang sudah ada)

Worker adalah skrip satu kali jalan, bukan server:

```
[SQL/app] --insert--> notification_outbox
                              |
                    (scheduler tiap 1 menit)
                              v
              node scripts/notification-worker.mjs
                              |
        1. rpc claim_notification_outbox(worker, limit)
           -> tandai baris "processing" + lock, kembalikan barisnya
        2. POST {WA_WORKER_URL}/messages/text  (header Bearer WA_WORKER_TOKEN)
        3. sukses -> rpc complete_notification_outbox (status sent)
           gagal  -> rpc fail_notification_outbox
                     backoff 60s / 5m / 15m / 1j
                     percobaan ke-5 -> status "dead"
```

Poin penting:

- Aplikasi **tidak pernah** mengirim WhatsApp langsung. Fitur hanya menulis ke outbox.
- `claim_*` memakai `for update skip locked`, jadi dua worker boleh jalan bersamaan tanpa dobel kirim.
- `idempotency_key` mencegah pesan yang sama ditulis dua kali.
- Worker butuh 4 env: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WA_WORKER_URL`, `WA_WORKER_TOKEN`.
- Di mesin pengembangan `WA_PROVIDER=mock` → tidak perlu worker sama sekali.
- Produksi: jalankan tiap menit lewat Task Scheduler (Windows) atau `pm2` cron; harus satu jaringan dengan OpenWA.

### 5.2 Kenapa template sekarang tidak berpengaruh

`enqueue_daily_notifications` menulis teks pesan **langsung di SQL**. Tabel `notification_templates` diisi seed tapi tidak dibaca kode mana pun. Jadi mengedit template di UI tidak akan mengubah pesan apa pun sampai fungsi itu diubah.

`notification_outbox` sudah punya kolom `template_key` dan `payload` — belum dipakai, dan memang disiapkan untuk ini.

### 5.3 Rencana penyambungan (satu migrasi `0038_notification_templates.sql`)

1. Fungsi baru:

```sql
create or replace function public.render_notification_template(p_key text, p_vars jsonb)
returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare v_body text; v_k text; v_v text;
begin
  select body into v_body from public.notification_templates
   where key = p_key and active order by updated_at desc limit 1;
  if v_body is null then return null; end if;
  for v_k, v_v in select key, value from jsonb_each_text(p_vars) loop
    v_body := replace(v_body, '{{' || v_k || '}}', v_v);
  end loop;
  return v_body;
end $$;
```

2. Setiap `insert into notification_outbox` di `enqueue_daily_notifications` diubah:

```sql
v_body := coalesce(
  public.render_notification_template('visit_reminder_h1',
    jsonb_build_object('owner_name', v_row.owner_name, 'pet_name', v_row.pet_name,
                       'date', ..., 'time', ...)),
  '<teks lama sebagai fallback>'
);
insert into public.notification_outbox
  (idempotency_key, to_phone, template_key, payload, body, ref_type, ref_id)
values (..., 'visit_reminder_h1', jsonb_build_object(...), v_body, ...)
on conflict do nothing;
```

Fallback penting: kalau template dihapus/nonaktif, pesan tetap terkirim dengan teks lama.

3. Butuh join `owners.full_name` (sekarang hanya `o.phone`).

4. Worker **tidak diubah** — tetap mengirim `body`.

Pemetaan yang dipakai:

| Pesan | template_key | Variabel | Status |
|---|---|---|---|
| appointment-h1 | `visit_reminder_h1` | owner_name, pet_name, date, time | template ada |
| booster-h1 | `vaccine_due` | owner_name, pet_name, vaccine_name, due_date | template ada |
| receivable | `invoice_due` | owner_name, pet_name, invoice_number, amount | template ada |
| followup-h1/h3 | `visit_followup` | owner_name, pet_name, days | **template baru** |
| stock-min | `stock_min` | drug_name, stock, min_stock | **template baru** (internal klinik) |
| booking_confirmed | — | — | belum ada pemanggil |
| boarding_update | — | — | belum ada pemanggil |

Dua key terakhir sengaja tidak dipaksakan; menyambungkannya berarti menambah pemanggil di alur konfirmasi booking dan catatan rawat inap (pekerjaan terpisah).

### 5.4 UI template

Tab `?tab=template`:

- Daftar template: key, judul, status aktif, deskripsi.
- Editor: judul + isi, daftar variabel yang tersedia per key, pratinjau dengan contoh nilai.
- Simpan → UPDATE + audit.
- Nonaktifkan → pesan kembali memakai teks fallback.

### 5.5 Verifikasi

- `select public.render_notification_template('visit_reminder_h1', '{"pet_name":"Milo"}')` sebelum/sesudah edit.
- Jalankan `enqueue_daily_notifications(today)` di DB uji → cek `body` dan `template_key` di outbox.
- Dengan `WA_PROVIDER=mock`, jalankan `notification-worker.mjs` terhadap mock server untuk memastikan alur claim → send → complete.

---

## 5A. Membersihkan data E2E di database live

### 5A.1 Temuan (per 27 Nov 2026)

| Artefak | Jumlah | Catatan |
|---|---|---|
| `owners` bernama `E2E Owner *` | 6 | semua dibuat hari ini |
| `pets` bernama `E2E Pet *` | 6 | semua dibuat hari ini |
| `visits` milik hewan E2E | 6 | status selesai/lunas |
| `invoices` milik owner E2E | 4 | `INV-20261127-0015..0018`, total 98.000 masing-masing |
| `invoices` milik **Budi Santoso** (klien seed) | 9 | `INV-20261127-0006..0014`, juga dibuat oleh E2E hari ini |

Yang terakhir penting: laporan pendapatan hari ini ikut menghitung 13 invoice test
(± Rp 1.274.000), jadi sekadar mengarsipkan hewan **tidak cukup**.

### 5A.2 Kendala: append-only

Trigger berikut menolak DELETE, bahkan untuk `service_role`:

- `medical_records_guard` — rekam medis
- `prescriptions_append_only` — resep
- `stock_movements_append_only` — ledger stok
- `invoice_items_guard` — item invoice

Jadi pembersihan harus eksplisit dan disetujui, bukan sekadar `delete from`.

### 5A.3 Rencana eksekusi (satu transaksi)

1. **Ekspor dulu**: `select` semua baris yang akan dihapus ke file JSON di
   `C:\Users\Ikhwan\AppData\Local\Temp\opencode\e2e-backup-<tanggal>.json`
   (owners, pets, visits, invoices, invoice_items, payments, medical_records,
   prescriptions, vaccinations, vitals, stock_movements, grooming_bookings,
   boarding_stays, boarding_logs, notification_outbox).
2. `set local session_replication_role = replica;` — melewati guard trigger
   **hanya di transaksi ini** (bukan mengubah definisi trigger).
3. Hapus berurutan (anak → induk):
   `notification_outbox` → `stock_movements` → `prescriptions` → `medical_records`
   (+ diagnosis, treatment) → `vitals` → `vaccinations` → `boarding_logs` →
   `boarding_stays` → `grooming_bookings` → `payments` → `invoice_items` →
   `invoices` → `visits` → `pets` → `owners`
   dengan filter `E2E%` atau `INV-20261127-%` (per transaksi, bukan seluruh tabel).
4. `set local session_replication_role = origin;` lalu `commit`.
5. Verifikasi: 0 baris `E2E%`, laporan pendapatan hari ini = Rp 0, daftar pasien
   bersih, antrean hari ini kosong.

**Catatan penting:** langkah ini melanggar semangat aturan append-only, tetapi
hanya untuk **data uji**, bukan data klinik. Untuk ke depan: E2E dijalankan ke
project Supabase terpisah (staging) atau menyediakan skrip teardown sendiri.

### 5A.4 Setelah bersih

- Seed punya 1 hewan milik klien portal (Milo). Uji portal `tagihan` membutuhkan
  minimal satu invoice; karena semua invoice test dihapus, assertion `INV-…` di
  `portal.spec.ts` perlu dibuat opsional atau spec-nya membuat invoice sendiri.

---

## 6. Fitur tambahan (hasil diskusi lanjutan)

### 6.1 Aset pengguna: foto profil & lampiran rekam medis

**Tiga bucket, bukan satu:**

| Bucket | Publik? | Isi | Batas |
|---|---|---|---|
| `clinic-assets` | ya | logo, foto landing, favicon, app icon | 2 MB, gambar |
| `avatars` | ya | foto profil owner & pet | 2 MB, gambar |
| `medical-attachments` | **tidak** | foto/PDF lampiran rekam medis | 2 MB gambar, 10 MB PDF |

Path foto profil selalu memakai UUID, jadi tidak bisa ditebak walau bucket publik:

```
owners/<owner_id>/<uuid>.<ext>
pets/<pet_id>/<uuid>.<ext>
medical/<pet_id>/<uuid>.<ext>
```

Kolom baru (migrasi `0040_user_assets.sql`) — `pets.photo_path` **sudah ada**:

```sql
alter table public.owners add column photo_path text;
-- pets.photo_path sudah ada sejak 0002/0003, tidak perlu ditambah

create table public.medical_attachments (
  id          uuid primary key default gen_random_uuid(),
  pet_id      uuid not null references public.pets (id),
  visit_id    uuid references public.visits (id),
  record_id   uuid references public.medical_records (id),
  path        text not null,
  mime_type   text not null,
  size_bytes  bigint not null check (size_bytes > 0),
  title       text,
  uploaded_by uuid not null references public.staff (id),
  created_at  timestamptz not null default now()
);
alter table public.medical_attachments enable row level security;
```

Policy lampiran: baca = staf klinis (`vet`, `paramedic`, `owner`, `admin`) **atau**
klien pemilik hewan (`app.owns_pet(pet_id)`); tulis = staf klinis. Karena bucket
privat, tampilan memakai **signed URL** berumur pendek (60 detik) yang dibuat di
server, bukan URL publik.

Lampiran bersifat **append-only**, sama seperti rekam medis: tidak ada hapus,
koreksi = unggah baru dengan catatan. File di Storage ikut dihapus hanya bila
barisnya memang dibatalkan lewat mekanisme yang disetujui (di luar v1).

Upload foto profil: di portal klien (owner & pet) dan di detail pet pada admin.
Resize/kompresi di server tidak dilakukan v1 — cukup validasi ukuran; `shortcut:`
kompresi baru saat ada keluhan ukuran.

### 6.2 Tab Pasien/Klien: sidebar bertingkat + halaman detail pet

**Sekarang:** `/admin/pasien` menampilkan pemilik; klik satu baris membuka detail
**pemilik** beserta daftar hewannya.

**Yang diminta:** sidebar yang bisa dilipat dengan dua submenu — **Pemilik** dan
**Hewan**. Klik hewan membuka **detail hewan**, bukan detail pemilik.

Rute baru:

```
/admin/pasien                    ringkasan / daftar (default: Pemilik)
/admin/pasien/pemilik/[id]       detail pemilik + daftar hewan (pindahan dari [id])
/admin/pasien/hewan/[id]         detail hewan (baru)
```

Isi halaman detail hewan:

- kartu identitas: nama, spesies, ras, jenis kelamin, umur, berat, foto, status steril
- pemilik: nama, telepon, tombol ke detail pemilik
- peringatan: alergi & kondisi aktif
- riwayat kunjungan + rekam medis per kunjungan (SOAP, diagnosis, tindakan, resep)
- kartu vaksin (tautan ke `/admin/vaksinasi` / `/portal/vaksin/[petId]`)
- lampiran (§6.1)
- aksi: ubah data (sheet kanan), nonaktifkan

**Pekerjaan data yang dibutuhkan:** belum ada query riwayat medis per hewan.
`src/lib/db/medical-records.ts` hanya punya `listMedicalRecordsByVisit`. Tambah
`listMedicalHistoryByPet(petId)` (join `visits` → `medical_records` → diagnosis →
tindakan) di `src/lib/db/medical-records.ts`.

**Izin (sudah diputuskan: manajemen boleh melihat).** Policy baca
`medical_records` saat ini hanya `vet` dan `paramedic`. Migrasi
`0040_medical_record_read.sql`:

```sql
drop policy medical_records_read on public.medical_records;
create policy medical_records_read on public.medical_records
  for select to authenticated
  using (app.has_role(array['owner', 'admin', 'vet', 'paramedic']));
```

Tulis rekam medis tetap **dokter saja** (tidak berubah).

Sidebar bertingkat: `ADMIN_NAV` saat ini datar per grup. Perlu dukungan satu
level anak menu (`children`), plus state buka/tutup di komponen sidebar yang sudah
ada (client component). Tidak perlu library baru.

### 6.3 Rawat inap: dashboard bento

Halaman `/admin/rawat-inap` diubah dari tabel menjadi **bento grid**:

- kartu ringkas: kandang terpakai / total, pasien hari ini, catatan harian belum diisi, akan pulang hari ini
- grid kandang: satu kartu per kandang (kode, jenis, penghuni, sejak kapan, status)
- kartu "perlu perhatian": catatan harian terlambat, jadwal kontrol
- aksi per kandang: tambah hunian, tulis catatan harian, pulangkan → **sheet kanan**

Data sudah ada (`boarding_stays`, `boarding_logs`, `kennels`); ini pekerjaan UI +
satu query agregat.

### 6.4 Semua CRUD memakai sheet dari kanan

`src/components/ui/sheet.tsx` sudah ada — tidak perlu dependency baru.

Aturan:

- Form tambah/ubah selalu di `<Sheet>` yang muncul dari kanan, bukan halaman baru.
- Daftar tetap di halaman; setelah simpan, sheet tertutup dan daftar di-revalidate.
- Form yang sudah ada (`forms.tsx` di tiap modul) dipakai ulang di dalam sheet.
- Berlaku untuk: pasien (pemilik & hewan), rawat inap, farmasi, jadwal, vaksinasi,
  grooming, kasir (invoice manual), pengaturan.

Ini perubahan lintas halaman, jadi dikerjakan **satu modul per commit** — bukan
sekali sapu — supaya `npm run check` dan E2E tetap hijau di tiap langkah.

### 6.5 Interactive product tour (paling akhir)

Dikerjakan setelah semua fitur stabil.

- Library: `driver.js` (±5 KB, MIT) — sorotan elemen + popover, tanpa mengubah
  markup produksi selain atribut `data-tour`.
- Definisi tur per peran di `src/lib/tour.ts`: admin, resepsionis, dokter,
  paramedis, klien portal.
- Tombol "Panduan" di header untuk memutar ulang.
- Status "sudah pernah lihat": `localStorage` (tanpa tabel baru) + tombol putar
  ulang. Kalau nanti perlu lintas perangkat, baru pindah ke kolom DB.
- Harus menghormati `prefers-reduced-motion` dan bisa ditutup dengan Esc.

### 6.6 Fase lain yang tabelnya sudah ada tapi belum ada UI

- **Kandang** (`kennels`): kode, jenis, kapasitas, aktif.
- **Program vaksin** (`vaccine_programs`): kode, spesies, interval booster, core, aktif.
- **Pajak** (`clinic_settings.tax_percent`): **jangan ditampilkan dulu** sampai
  disambungkan ke pembuatan invoice (`tax` saat ini selalu 0).

---

## 7. Urutan pengerjaan

| Milestone | Isi | Migrasi | Perkiraan diff |
|---|---|---|---|
| **M4.6** | Profil klinik + bucket aset + landing dari DB + favicon/icon | `0037_clinic_profile.sql` | ~400 baris |
| **M4.7** | Layanan & tarif | tanpa migrasi | ~350 baris |
| **M4.8** | Template WA + penyambungan worker | `0038_notification_templates.sql` | ~250 baris |
| **M4.9** | Manajemen akun pegawai (+ gabung owner/admin) | `0039_staff_email.sql` | ~400 baris |
| **M5.0** | Pasien: sidebar bertingkat + detail hewan + riwayat medis (+ izin baca manajemen) | `0040_medical_record_read.sql` | ~450 baris |
| **M5.1** | CRUD sheet — per modul (pasien, farmasi, jadwal, vaksinasi, grooming, kasir) | tanpa migrasi | ~100 baris/modul |
| **M5.2** | Foto profil + lampiran medis (bucket & tabel) | `0041_user_assets.sql` | ~350 baris |
| **M5.3** | Rawat inap bento grid | tanpa migrasi | ~350 baris |
| **M5.4** | Product tour (`driver.js`) | tanpa migrasi | ~300 baris |

Alasan urutan:

1. M4.6–M4.9 menutup data contoh, "Rp 0", pengingat, dan akun pegawai.
2. M5.0 mengubah rute pasien dan menambah izin baca rekam medis untuk manajemen.
3. M5.1 (sheet) dikerjakan setelah M5.0 agar form pasien ikut pindah sekali jalan.
4. M5.2 (foto & lampiran) menyusul setelah detail hewan ada, sesuai keputusan.
5. M5.3 dan M5.4 paling akhir karena bergantung pada semua halaman di atas.

Setiap milestone tetap mematuhi batas diff repo (±400 baris) dan `PROGRESS.md`
diperbarui di akhir.

---

## 8. File utama yang disentuh

**Baru**

```
src/app/admin/pengaturan/page.tsx
src/app/admin/pengaturan/profil-form.tsx
src/app/admin/pengaturan/layanan/page.tsx (atau satu file dengan tab)
src/app/admin/pengaturan/template-form.tsx
src/app/admin/pengaturan/actions.ts
src/app/admin/pegawai/page.tsx
src/app/admin/pegawai/forms.tsx
src/app/admin/pegawai/actions.ts
src/lib/supabase/admin.ts
src/lib/db/settings.ts
src/lib/db/services.ts
src/lib/db/staff.ts
src/lib/domain/clinic.ts (+ test)
src/lib/domain/service.ts (+ test)
src/lib/db/assets.ts            (upload/hapus bucket, signed URL)
src/app/admin/pasien/hewan/[id]/page.tsx
src/app/admin/pasien/pemilik/[id]/page.tsx
src/components/admin/sidebar-nav.tsx (bila sidebar belum dipisah)
src/lib/tour.ts + src/components/product-tour.tsx (M5.4)
```

**Diubah**

```
src/lib/nav.ts
src/app/page.tsx
src/app/layout.tsx
next.config.ts
src/lib/db/billing.ts (tipe clinic settings)
supabase/migrations/0037..0040
PROGRESS.md
```

**Dihapus**

```
src/lib/clinic-info.ts
src/app/admin/pasien/[id]/page.tsx   (dipindah ke pemilik/[id])
```

---

## 9. Definisi selesai

- `npm run check` hijau (termasuk test baru untuk `clinic.ts` dan `service.ts`).
- `npm run test:e2e` tetap 7/7.
- Bucket + policy RLS aktif; file > 2 MB dan MIME salah ditolak.
- Setiap perubahan profil, tarif, template, dan akun menulis `audit_logs`.
- Tidak ada `float` untuk uang; harga tetap `bigint`.
- Tidak ada data contoh tersisa di landing (alamat/FAQ/jam dari DB).
- `PROGRESS.md` diperbarui.
- Uji manual: login sebagai resepsionis → Pengaturan & Pegawai tidak bisa dibuka (menu tidak tampil dan URL ditolak).

---

## 10. Status keputusan

Sudah dijawab:

1. **Owner + admin digabung** — wewenang sama, label UI "Admin", tanpa migrasi data (§4.6).
2. **Password awal** — tampilkan sekali; undangan email ditunda sampai SMTP siap (§4.7).
3. **Jam buka** — berbeda per hari, bebas diubah admin.
4. **Sosmed** — IG, TikTok, LinkedIn, WA + platform tambahan bebas (§2.1).
5. **Foto landing** — satu foto di slot hero "Foto menyusul" (§2.5).
6. **Bucket** — `clinic-assets` (aset klinik), `avatars`, `medical-attachments` (§6.1).

Masih terbuka:

7. **Rekam medis untuk owner/admin** — **sudah diputuskan: boleh melihat.**
   Policy baca diperluas, tulis tetap dokter (§6.2).
8. **Data E2E** — **dibersihkan lebih dulu**, sebelum milestone apa pun. Rencana
   rinci ada di §5A.
9. **Urutan M5** — **detail hewan dulu (M5.0), lampiran menyusul (M5.2).**

Belum ada pertanyaan terbuka lain. Rencana siap dieksekusi setelah beralih dari
mode Plan ke agent build.
