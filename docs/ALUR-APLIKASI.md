# Alur Aplikasi Klinik Hewan

Dokumen ini memetakan **semua alur yang ada di repo** per 25 November 2026: alur
yang sudah berjalan, alur yang baru berupa skema/domain, dan alur yang masih
placeholder. Isinya disusun dari kode di `src/`, migrasi di `supabase/migrations/`,
dan ADR di `docs/adr/` — bukan spesifikasi baru.

> **Pasien adalah hewan, bukan pemilik.** Satu pemilik (`owners`) bisa punya banyak
> hewan (`pets`). Semua riwayat medis menempel ke `pet_id`.

## Legenda status

| Simbol | Arti |
|---|---|
| ✅ | Berfungsi end-to-end: UI → Server Action → domain/DB → RLS |
| 🟡 | Sebagian: UI/demo atau domain ada, tetapi alurnya belum lengkap |
| 📦 | Skema/domain/trigger tersedia, belum ada UI atau worker |
| 🧭 | Placeholder / rencana milestone berikutnya |
| 🔒 | Guard peran atau RLS |
| 📝 | Menulis `audit_logs` |

Status singkat:

- ✅ Auth login, logout, daftar klien, routing peran.
- ✅ Booking publik, jadwal dokter, jam libur, keputusan booking.
- ✅ Tambah pemilik; tambah/ubah hewan; alergi/kondisi; pencarian pasien.
- ✅ Walk-in, check-in booking, nomor antrean, triase, jalur darurat, transisi status.
- ✅ Rekam medis SOAP, diagnosis, tindakan, peringatan alergi.
- 🟡 Dashboard admin dan beranda portal masih data contoh.
- 📦 Resep/dosis, farmasi/stok, kasir/invoice/pembayaran, vaksinasi,
  rawat inap, grooming, outbox worker, webhook.
- 🧭 Portal booking/riwayat/tagihan, laporan, pengaturan, pengingat.

## Daftar isi

1. [Aktor dan konteks sistem](#1-aktor-dan-konteks-sistem)
2. [Lapisan aplikasi dan aturan main](#2-lapisan-aplikasi-dan-aturan-main)
3. [Matriks fitur: sudah vs belum](#3-matriks-fitur-sudah-vs-belum)
4. [Auth, sesi, dan routing peran](#4-auth-sesi-dan-routing-peran)
5. [Landing publik dan booking online](#5-landing-publik-dan-booking-online)
6. [Jadwal dokter dan jam libur](#6-jadwal-dokter-dan-jam-libur)
7. [Keputusan booking oleh staf](#7-keputusan-booking-oleh-staf)
8. [Data pemilik, hewan, alergi, kondisi](#8-data-pemilik-hewan-alergi-kondisi)
9. [Antrean: walk-in, check-in, triase, darurat](#9-antrean-walk-in-check-in-triase-darurat)
10. [Siklus hidup kunjungan](#10-siklus-hidup-kunjungan)
11. [Portal klien](#11-portal-klien)
12. [Rekam medis, diagnosis, tindakan, dosis](#12-rekam-medis-diagnosis-tindakan-dosis)
13. [Farmasi, stok, dan FIFO](#13-farmasi-stok-dan-fifo)
14. [Kasir, invoice, pembayaran, webhook](#14-kasir-invoice-pembayaran-webhook)
15. [Notifikasi WhatsApp dan outbox](#15-notifikasi-whatsapp-dan-outbox)
16. [Vaksinasi, rawat inap, grooming](#16-vaksinasi-rawat-inap-grooming)
17. [RLS, grant, dan audit](#17-rls-grant-dan-audit)
18. [Kumpulan kasus gagal dan pesan](#18-kumpulan-kasus-gagal-dan-pesan)
19. [Katalog state machine](#19-katalog-state-machine)
20. [Peta file kunci dan perintah](#20-peta-file-kunci-dan-perintah)

---

## 1. Aktor dan konteks sistem

| Aktor | Identitas | Bisa apa |
|---|---|---|
| Pengunjung publik | `anon` (tanpa login) | Landing, `/booking`, melihat dokter/jadwal/slot, mengirim booking `pending` |
| Klien | `auth.users` + `owner_users` | Login, portal, logout; RLS hanya data miliknya |
| Resepsionis | `staff.role = receptionist` | Cari/tambah pemilik & hewan, putuskan booking, check-in, panggil antrean, batal, tandai lunas/selesai |
| Dokter | `staff.role = vet` | Triase, periksa, tindakan, rekam medis, diagnosis, resep, setujui dosis |
| Paramedis | `staff.role = paramedic` | Triase, tindakan; **tidak** boleh menulis rekam medis/resep |
| Owner/Admin | `staff.role = owner/admin` | Semua alur staf, jadwal, audit; pengaturan masih placeholder |
| Worker outbox | `service_role` | Klaim & kirim `notification_outbox` (belum ada di repo) |
| Provider WA | adapter | `mock` (default) atau open-wa |
| Provider pembayaran | adapter | `manual` (default) atau QRIS statis |

```mermaid
flowchart LR
  P["Pengunjung publik"] --> L["Landing /"]
  L --> B["Booking /booking"]
  K["Klien"] --> M["Masuk /masuk"]
  S["Staf klinik"] --> M
  M --> AD["Dashboard /admin"]
  M --> PT["Portal /portal"]
  B --> SA["Server Actions"]
  AD --> SA
  PT --> SA
  SA --> DOM["Domain murni<br/>visit-status, queue, scheduling, patient, money, fifo, dose"]
  SA --> DB["lib/db"]
  DB --> SB["Supabase PostgREST + RLS"]
  SA --> AUD["audit_logs"]
  SA --> OUT["notification_outbox"]
  W["Worker outbox<br/>belum ada"] -.-> OUT
  W -.-> WA["Provider WhatsApp"]
  PAY["Provider pembayaran"] -.-> BIL["Invoice / payments"]
```

**Satu klinik, satu tenant.** Tidak ada `tenant_id`; semua data milik klinik ini.
Keputusan ini ada di ADR 0002.

---

## 2. Lapisan aplikasi dan aturan main

```mermaid
flowchart TD
  UI["Halaman / form"] --> ACT["Server Action<br/>src/app/.../actions.ts"]
  ACT --> GUARD["guardStaff + zod + aturan domain"]
  GUARD --> DOM["src/lib/domain/...<br/>fungsi murni, tanpa I/O"]
  ACT --> DB["src/lib/db/...<br/>satu-satunya akses database"]
  DB --> SB["Supabase client sesi / anon"]
  SB --> RLS["RLS + GRANT"]
  RLS --> PG["Postgres"]
  ACT --> AUD["writeAudit"]
  ACT --> OUT["insert notification_outbox"]
  PG --> VIEW["View bantu<br/>v_visit_queue, v_patient_directory, dll."]
```

Urutan baku Server Action (dijelaskan di `src/lib/action.ts`):

1. `guardStaff(roles, path)` — Supabase aktif, sesi ada, peran diizinkan.
2. Validasi `zod` di server (bukan hanya HTML).
3. Panggil domain murni untuk aturan bisnis.
4. Tulis lewat `src/lib/db/*`.
5. `writeAudit(...)` untuk aksi sensitif.
6. `revalidatePath(...)`, lalu redirect atau kembalikan state.

Aturan yang tidak boleh dilanggar:

- **Dosis adalah saran.** `calculated_dose_mg` bukan keputusan; yang dipakai adalah
  `approved_dose_mg` + `approved_by` (harus dokter aktif).
- **Uang integer rupiah.** `bigint` di DB, `money.ts` di aplikasi. Tidak ada float.
- **Stok hanya lewat ledger.** Tidak ada `UPDATE stock`; semua lewat
  `stock_movements`, dihitung oleh `v_batch_remaining`.
- **Rekam medis append-only.** Tidak ada hard delete; koreksi = baris baru dengan
  `supersedes_id`.
- **Transisi status kunjungan** divalidasi server lewat `canTransition` /
  `assertTransition`, bukan hanya tombol UI.
- **Pesan WA tidak dikirim inline.** Fitur menulis ke `notification_outbox`.
- **Semua tabel baru** wajib RLS + policy + grant.

---

## 3. Matriks fitur: sudah vs belum

| Area | UI | Server Action | Domain | DB / RLS | Status |
|---|---|---|---|---|---|
| Landing publik | ✅ | — | — | — | ✅ |
| Login / logout | ✅ | ✅ | — | Auth + `staff`/`owner_users` | ✅ |
| Daftar klien mandiri | ✅ | ✅ | zod | Trigger `handle_new_client` + audit | ✅* |
| Booking publik | ✅ | ✅ | `scheduling.ts` | `booking_requests` + view publik | ✅ |
| Jadwal dokter & cuti | ✅ | ✅ | `scheduling.ts` | `doctor_schedules`, `staff_time_off` | ✅ |
| Keputusan booking | ✅ | ✅ | — | `booking_requests`, `visits` | ✅ |
| Pemilik (tambah) + hewan (tambah/ubah) | ✅ | ✅ | `patient.ts` | `owners`, `pets` | ✅ |
| Alergi & kondisi | ✅ | ✅ | `patient.ts` | `pet_allergies`, `pet_conditions` | ✅ |
| Antrean & walk-in | ✅ | ✅ | `queue.ts` | `visits`, `v_visit_queue` | ✅ |
| Check-in booking | ✅ | ✅ | `queue.ts` | `visits`, `v_confirmed_visits` | ✅ |
| Triase & vital | ✅ | ✅ | `queue.ts` | `vitals` | ✅ |
| Jalur darurat | ✅ | ✅ | `queue.ts` | `visits.priority` | ✅ |
| Transisi kunjungan | ✅ | ✅ | `visit-status.ts` | `visits.status` CHECK | ✅ |
| Dashboard admin | 🟡 demo | — | — | — | 🟡 |
| Portal beranda | 🟡 demo | — | — | — | 🟡 |
| Portal booking/riwayat/tagihan | 🧭 | — | — | RLS siap | 🧭 |
| Rekam medis SOAP | ✅ | ✅ | `medical-record.ts` | `medical_records` + trigger | ✅ |
| Diagnosis & tindakan | ✅ | ✅ | `medical-record.ts` | `diagnoses`, `treatments` + trigger | ✅ |
| Resep & approval dosis | ✅ | ✅ | `prescription.ts` | `prescriptions` + trigger | ✅ |
| Farmasi & stok FIFO | ✅ `/admin/farmasi` + dispense di `/admin/medis` | ✅ | `prescription.ts`, `inventory.ts` | `drugs`, `drug_batches`, `stock_movements` | ✅ |
| Kasir / invoice | ✅ | ✅ | `billing.ts`, `money.ts` | `invoices`, `invoice_items` + trigger | ✅ |
| Pembayaran | ✅ | ✅ | `billing.ts`, adapter | `payments` + sync trigger + RPC | ✅ |
| Webhook pembayaran | — | — | — | `webhook_events` | 📦 |
| Outbox notifikasi | — | — | `outbox.ts` | `notification_outbox`, `notification_logs` | 📦 |
| Worker outbox | — | — | ✅ retry | DB siap | 📦 |
| Vaksinasi | 🧭 | — | — | `vaccinations` + trigger + view | 📦 |
| Rawat inap/penitipan | 🧭 | — | — | `boarding_stays`, `boarding_logs` | 📦 |
| Grooming | 🧭 | — | — | `grooming_bookings` | 📦 |
| Laporan/pengaturan/pengingat | 🧭 | — | — | sebagian | 🧭 |

\* Signup sukses end-to-end bergantung pada konfirmasi email Supabase. Bila
konfirmasi aktif dan SMTP bawaan kena rate limit, akun dibuat tetapi pengguna harus
konfirmasi lewat email sebelum bisa masuk.

---

## 4. Auth, sesi, dan routing peran

### 4.1 Login

Login memakai Supabase Auth di **browser** (`getSupabaseBrowserClient()`), lalu
Server Action `resolveLanding()` membaca cookie sesi dan memilih tujuan.

```mermaid
sequenceDiagram
  actor U as Pengguna
  participant P as Halaman /masuk
  participant B as Browser Supabase
  participant A as resolveLanding
  participant R as Route tujuan
  U->>P: buka /masuk?next=...
  P->>P: getSession()
  alt sudah login
    P-->>U: redirect landingPath()
  else belum login
    P-->>U: form Masuk / Daftar
    U->>B: signInWithPassword(email, password)
    B-->>U: sesi + cookie
    U->>A: resolveLanding(next)
    A->>A: getSession() + landingPath()
    A-->>U: /admin atau /portal
    U->>R: router.push + router.refresh
  end
```

`landingPath()`:

- Tanpa sesi → `/masuk`.
- Staf → `/admin`.
- Klien (`owner_users`) → `/portal`.
- `next` hanya dipakai jika masih di area peran yang sama (`/admin...` untuk staf,
  `/portal...` untuk klien). Ini mencegah open redirect dan mencegah klien dilempar
  ke `/admin`.

### 4.2 Routing dan guard berlapis

| Lapisan | Yang dilakukan | Gagal → |
|---|---|---|
| `src/proxy.ts` | Refresh cookie Supabase; cek optimistis `/admin` & `/portal` | Redirect `/masuk?next=...` |
| `src/app/masuk/page.tsx` | Jika sudah login, langsung ke `landingPath()` | — |
| `src/app/admin/layout.tsx` | Tanpa sesi → masuk; sesi non-staf → portal | `/masuk?next=/admin` atau `/portal` |
| `requireStaff()` | Dipakai tiap halaman admin | `/masuk?next=/admin` atau `/portal` |
| `guardStaff()` | Dipakai tiap Server Action | State error, bukan redirect |
| RLS | Gerbang terakhir di database | 0 baris / `42501` / RLS violation |

Proxy **tidak menebak peran**. Tujuan setelah login ditentukan `landingPath()` di
server. Ini sengaja: sebelumnya akun klien terlempar bolak-balik `/admin → /masuk`
sampai browser time out.

```mermaid
flowchart TD
  A["Request /admin/..."] --> B{"Cookie sesi valid?"}
  B -- tidak --> B1["proxy: /masuk?next=..."]
  B -- ya --> C{"auth.users?"}
  C -- tidak --> B1
  C -- ya --> D{"staff aktif?"}
  D -- ya --> E["requireStaff + guardStaff"]
  D -- tidak --> F{"owner_users?"}
  F -- ya --> F1["/portal"]
  F -- tidak --> D1["RLS: 0 baris / ditolak"]
  E --> G["RLS staf"]
```

### 4.3 Daftar klien mandiri

Form di `/masuk` mengirim `signUpAction` (Server Action), bukan browser client.
Metadata yang dikirim ke Supabase:

```json
{
  "full_name": "Nama",
  "phone": "628...",
  "account_type": "client"
}
```

```mermaid
sequenceDiagram
  actor C as Calon klien
  participant F as Form daftar
  participant A as signUpAction
  participant G as Supabase Auth
  participant T as Trigger handle_new_client
  participant O as owners / owner_users
  participant L as audit_logs
  C->>F: nama, WhatsApp, email, sandi
  F->>A: submit
  A->>A: zod + normalizePhone + lowercase email
  alt valid
    A->>G: auth.signUp(metadata)
    G->>T: after insert auth.users
    T->>O: buat owners / tautkan owner_users
    T->>L: client.signup
    alt Supabase memberi sesi
      A-->>C: redirect /portal
    else konfirmasi email aktif
      A-->>C: pesan cek email
    end
  else tidak valid
    A-->>C: field errors
  end
```

Aturan trigger `app.handle_new_client()`:

1. Hanya `account_type = 'client'`.
2. Nomor harus cocok `^628[0-9]{7,11}$`; metadata tidak valid → trigger berhenti,
   signup tetap berhasil tetapi tidak ada data pemilik.
3. `insert into owners ... on conflict (phone) do nothing`.
4. Jika pemilik sudah tertaut ke user lain → **tidak** menautkan; audit
   `client.signup` dengan `linked=false`, `reason=owner_already_linked`.
5. Jika pemilik lama punya email berbeda → **tidak** menautkan; audit
   `reason=email_mismatch`.
6. Jika aman → insert `owner_users`; audit `linked=true`.

Kasus dan hasil:

| Kasus | Hasil |
|---|---|
| Email sudah terdaftar | Pesan “Email sudah terdaftar. Silakan masuk.” |
| Rate limit email | Pesan “Batas pengiriman email tercapai…” |
| Pendaftaran dinonaktifkan | “Pendaftaran mandiri dinonaktifkan. Hubungi klinik.” |
| Email tidak valid | “Email tidak valid…” |
| Nomor sudah tertaut user lain | Akun dibuat, tidak ada tautan owner; audit `owner_already_linked` |
| Nomor lama punya email berbeda | Akun dibuat, tidak ada tautan; audit `email_mismatch` |
| Konfirmasi email aktif | Akun dibuat, pesan cek email; belum masuk portal |
| Konfirmasi email mati | Langsung redirect `/portal` |
| Domain `.test` | Ditolak GoTrue untuk signup baru; seed lama tetap bisa login |

Catatan: login klien memakai email + password dan WhatsApp hanya untuk notifikasi.
Trigger tidak mengklaim pemilik lama yang sudah punya email lain.

### 4.4 Logout

- Header `/portal` punya form `signOut` (selalu terlihat).
- `/portal/akun` punya kartu “Sesi” dengan tombol “Keluar”.
- `signOut()` memanggil `supabase.auth.signOut()` lalu redirect `/masuk`.
- Tidak ada audit logout.

### 4.5 Mode demo

Jika `NEXT_PUBLIC_SUPABASE_URL` / anon key kosong:

- Proxy membiarkan semua request.
- Admin layout memakai peran `owner` dan nama “Mode demo”.
- Login/daftar dinonaktifkan dengan pesan “Mode demo”.
- Booking publik menampilkan “Booking online belum aktif”.

---

## 5. Landing publik dan booking online

### 5.1 Landing

Landing `/` adalah halaman publik. Pintu auth hanya satu: tautan **“Masuk”** di
header menuju `/masuk`. Tombol “Portal klien” dan “Masuk dashboard” sudah dihapus
agar tidak ada dua jalan yang membingungkan. CTA booking menuju `/booking`.

### 5.2 Alur halaman booking

`/booking` tidak butuh akun dan memakai client **anon tanpa cookie**
(`getSupabasePublicClient()`), sehingga klien yang kebetulan login tetap dianggap
anon oleh policy insert.

```mermaid
flowchart TD
  A["Buka /booking dengan filter tanggal, dokter, jam"] --> B["connection(): render dinamis"]
  B --> C{"Supabase configured?"}
  C -- tidak --> C1["Kartu: booking belum aktif"]
  C -- ya --> D["Muat dokter, jadwal, cuti, layanan, slot terisi"]
  D --> E{"Gagal baca?"}
  E -- ya --> E1["Kartu: jadwal belum bisa dimuat"]
  E -- tidak --> F["generateSlots + blockPastSlots"]
  F --> G{"Jadwal cacat?"}
  G -- ya --> G1["Kartu: jadwal dokter belum lengkap"]
  G -- tidak --> H{"Dokter dan jam dipilih?"}
  H -- tidak --> I["Tampilkan semua slot + form kosong"]
  H -- ya --> J{"findSlot ada dan available?"}
  J -- tidak --> K["slotNotice + form kosong"]
  J -- ya --> L["Tampilkan BookingForm"]
```

Tanggal:

- Default hari ini (WIB).
- Jendela booking: hari ini sampai **60 hari** ke depan (inklusif).
- Tanggal lampau, terlalu jauh, atau format salah → notice, lalu fallback ke hari ini.
- Input tanggal memakai `min`/`max`, tetapi server tetap memvalidasi ulang.

Slot:

- Dihitung dari `doctor_schedules` (template mingguan) untuk dokter aktif.
- Dikurangi `staff_time_off` yang bertumpuk.
- Dikurangi slot terisi:
  - `visits` dengan status `booked, confirmed, checked_in, triaged, in_exam, treatment`;
  - `booking_requests` `pending/confirmed` yang **belum** punya `visit_id`.
- Slot yang sudah lewat atau kurang dari **30 menit** dari sekarang ditandai tidak
  tersedia oleh `blockPastSlots`.
- Slot tidak disimpan sebagai baris; selalu dihitung ulang.

### 5.3 Submit booking

Form mengirim: dokter, layanan (opsional), tanggal, jam, nama hewan, spesies, nama
pemilik, WhatsApp, keluhan (opsional).

```mermaid
flowchart TD
  S["Submit BookingForm"] --> A{"Supabase configured?"}
  A -- tidak --> A1["Booking online belum tersedia"]
  A -- ya --> B["zod bookingRequestSchema"]
  B --> C{"Valid?"}
  C -- tidak --> C1["Pesan + field errors"]
  C -- ya --> D["assertBookableDate"]
  D --> E{"Dalam 60 hari dan bukan lampau?"}
  E -- tidak --> E1["Tanggal sudah lewat / maksimal 60 hari"]
  E -- ya --> F["slotIso + isSlotPast"]
  F --> G{"Slot lewat / kurang 30 menit?"}
  G -- ya --> G1["Waktu tersebut sudah lewat"]
  G -- tidak --> H["Hitung ulang slot dari DB"]
  H --> I{"Slot ada dan kosong?"}
  I -- tidak --> I1["Jam tidak ada / sudah terisi"]
  I -- ya --> J["bookingReference + insert pending (anon)"]
  J --> K{"Unique error?"}
  K -- referensi --> L{"Percobaan kurang dari 2?"}
  L -- ya --> J
  L -- tidak --> L1["Gagal membuat nomor booking"]
  K -- slot --> K1["Slot baru saja diambil orang lain"]
  K -- lain --> K2["Gagal mengirim permintaan"]
  K -- tidak --> M["Sukses + nomor rujukan"]
```

Detail penting:

- **Referensi** `BK-YYYYMMDD-XXXXXX` dibuat di aplikasi (6 karakter dari alfabet
  tanpa karakter ambigu). Anon tidak punya izin SELECT, jadi nomor dikembalikan
  langsung dari hasil insert.
- **Balapan slot** dijaga indeks unik parsial
  `booking_requests_slot_unique (doctor_id, scheduled_at)` untuk status
  `pending/confirmed`. Jika dua orang menekan tombol bersamaan, yang kalah mendapat
  pesan “Slot tersebut baru saja diambil orang lain.”
- **Balapan referensi** ditangani retry sekali (maksimal 2 percobaan).
- Booking yang berhasil berstatus `pending`; **tidak ada WA otomatis** pada tahap ini.
  Petugas mengonfirmasi manual.

### 5.4 Status booking

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> confirmed: konfirmasi + buat visit
  pending --> rejected: tolak
  pending --> cancelled: batalkan
  confirmed --> [*]
  rejected --> [*]
  cancelled --> [*]
```

Tidak ada policy DELETE pada `booking_requests`; keputusan tetap tercatat. Anon
hanya boleh INSERT dengan `status = 'pending'`, `visit_id = null`,
`decided_by = null`.

---

## 6. Jadwal dokter dan jam libur

Halaman `/admin/jadwal` bisa dilihat semua staf. Yang boleh mengubah:

| Aksi | Peran |
|---|---|
| Lihat jadwal, cuti, booking | Semua staf |
| Tambah/nonaktifkan template jadwal | owner, admin |
| Tambah/hapus jam libur | owner, admin |
| Putuskan booking | owner, admin, resepsionis |

```mermaid
flowchart TD
  A["/admin/jadwal"] --> B["Muat dokter, rules, cuti, booking"]
  B --> C{"Peran"}
  C -- owner/admin --> D["Bisa kelola jadwal dan cuti"]
  C -- resepsionis --> E["Hanya putuskan booking"]
  C -- vet/paramedis --> F["Hanya lihat"]
  D --> G["Tambah rule: dokter, hari, jam, slot"]
  G --> H["Zod: weekday 0-6, HH:MM, end setelah start, slot 5-240"]
  H --> I["insert + audit schedule.create"]
  D --> J["Toggle aktif/nonaktif + audit schedule.toggle"]
  D --> K["Tambah cuti: mulai, selesai, alasan + audit"]
  K --> L["Slot yang bertumpuk otomatis diblokir"]
  D --> M["Hapus cuti + audit"]
```

Kasus:

- Rule nonaktif atau dokter nonaktif tidak muncul di view publik.
- Cuti hanya memblokir **slot baru**; booking/kunjungan yang sudah ada tidak otomatis
  dibatalkan.
- `v_public_time_off` hanya mengekspos cuti dengan `ends_at > now()`.
- Tidak ada unique constraint untuk rule yang bertumpuk. Dua rule yang overlap bisa
  menghasilkan slot ganda; UI belum mencegahnya.
- Validasi domain membatasi slot 5–240 menit; DB hanya `slot_minutes > 0`.
- Menghapus cuti mengembalikan slot ke halaman publik.

---

## 7. Keputusan booking oleh staf

Sumber: `/admin/jadwal` → daftar `pending`. Aksi tersedia untuk owner/admin/
resepsionis.

```mermaid
flowchart TD
  A["Resepsionis buka /admin/jadwal"] --> B{"Ada booking pending?"}
  B -- tidak --> B1["Tampilkan keputusan terakhir"]
  B -- ya --> C{"Pilih aksi"}
  C -- Konfirmasi --> D["getBookingRequest + cek masih pending"]
  D --> E["Cari owner by phone / buat minimal"]
  E --> F["Cari pet by owner+name / buat minimal"]
  F --> G["Insert visit confirmed source public"]
  G --> H["Update booking confirmed + visit_id"]
  H --> I["Audit booking.decide + visit.create"]
  C -- Tolak --> J["Update status rejected"]
  C -- Batalkan --> K["Update status cancelled"]
  J --> L["Audit booking.decide"]
  K --> L
  D --> M{"Gagal / sudah diputuskan / slot bentrok?"}
  M -- ya --> M1["Pesan gagal; booking tetap pending"]
```

Detail konfirmasi:

1. Booking harus masih `pending`.
2. Owner dicari berdasarkan nomor telepon (sudah dinormalisasi `62…`). Jika tidak
   ada, dibuat `owners` minimal (`full_name`, `phone`, `email = null`).
3. Hewan dicari berdasarkan `owner_id` + nama (case-insensitive, hanya yang belum
   diarsipkan). Jika tidak ada, dibuat `pets` minimal dengan spesies dari booking dan
   `sex = tidak_diketahui`.
4. **Kunjungan dibuat lebih dulu** (`status = confirmed`, `source = public`,
   `doctor_id` + `scheduled_at` + `scheduled_end_at` dari booking), lalu booking
   di-update dengan `visit_id`. Urutan ini penting agar indeks unik slot tidak
   bertabrakan.
5. Audit: `booking.decide` dan `visit.create`.
6. Revalidate `/admin/jadwal` dan `/admin/antrean`.

Kasus:

| Kasus | Hasil |
|---|---|
| Booking sudah diputuskan | “Permintaan sudah diputuskan.” |
| Dua staf mengonfirmasi bersamaan | Satu berhasil; yang lain gagal (unique / update nol baris) |
| Slot sudah dipakai kunjungan lain | Insert visit gagal `23505`; pesan gagal |
| Nama hewan sama milik owner yang sama | Memakai hewan yang sudah ada |
| Nomor telepon sama, nama pemilik beda | Memakai owner lama (berdasarkan telepon) |
| Owner/pet baru | Dibuat minimal; data bisa dilengkapi di `/admin/pasien` |
| Konfirmasi berhasil | Booking `confirmed`; kunjungan muncul di daftar check-in antrean |
| Tidak ada WA otomatis | Petugas menghubungi manual; UI mengingatkan |

Catatan konsistensi: konfirmasi menjalankan **dua request terpisah** (insert visit,
lalu update booking). Tidak ada transaksi/RPC. Jika update booking gagal setelah visit
dibuat — misalnya staf lain sudah memutuskan lebih dulu — kunjungan `confirmed` bisa
tertinggal tanpa booking tertaut. Belum ada kompensasi otomatis.

---

## 8. Data pemilik, hewan, alergi, kondisi

### 8.1 Pencarian pasien

`/admin/pasien` mencari lewat view `v_patient_directory`:

- Nama hewan, nama pemilik, atau nomor telepon.
- Query dibersihkan dari karakter `,()%\\`, dipotong 60 karakter.
- Nomor telepon ikut dicari hanya jika ≥ 4 digit.
- Maksimal 100 baris.
- Hewan dengan `archived_at` tidak ditampilkan.
- Ringkasan: jumlah alergi, jumlah kondisi, dan flag `has_severe_allergy`.

### 8.2 Tambah/ubah data

```mermaid
flowchart TD
  A["/admin/pasien"] --> B{"Aksi"}
  B -- Tambah pemilik --> C["ownerSchema"]
  C --> D{"Valid?"}
  D -- tidak --> D1["Field errors"]
  D -- ya --> E["insert owners"]
  E --> F{"Telepon duplikat?"}
  F -- ya --> F1["Nomor telepon sudah terdaftar"]
  F -- tidak --> G["Audit owner.create + redirect detail"]
  B -- Tambah hewan --> H["petSchema + owner valid"]
  H --> I["insert pet + audit pet.create"]
  B -- Ubah hewan --> J["Cek hewan milik owner + petSchema"]
  J --> K["update pet + audit pet.update"]
  B -- Tambah alergi --> L["Peran klinis + allergySchema"]
  L --> M["insert pet_allergies + audit"]
  B -- Tambah kondisi --> N["Peran klinis + conditionSchema"]
  N --> O["insert pet_conditions + audit"]
```

Validasi penting:

- Nama minimal 2 karakter, maksimal 120.
- Telepon dinormalisasi ke `62…`; harus `^628\d{7,11}$`.
- Email opsional; divalidasi formatnya.
- Berat 0,01–200 kg; tanggal lahir tidak boleh masa depan.
- Spesies: `kucing, anjing, kelinci, burung, lainnya`.
- Sex: `jantan, betina, tidak_diketahui`.
- Alergi: tingkat `ringan, sedang, berat`; kondisi punya tanggal diagnosis opsional.

Peran:

| Aksi | owner/admin | resepsionis | dokter | paramedis |
|---|---|---|---|---|
| Cari & lihat | ✅ | ✅ | ✅ | ✅ |
| Tambah pemilik | ✅ | ✅ | ❌ | ❌ |
| Ubah pemilik | ❌ | ❌ | ❌ | ❌ |
| Tambah/ubah hewan | ✅ | ✅ | ✅ | ✅ |
| Tambah alergi/kondisi | ✅ | ❌ | ✅ | ✅ |

Tampilan:

- Peringatan merah “Alergi berat” di daftar dan detail.
- Banner besar di detail jika ada alergi `berat`, berisi nama hewan + alergen.
- Hanya alergi/kondisi `active = true` yang ditampilkan.
- Belum ada UI untuk menonaktifkan alergi/kondisi, mengarsipkan hewan, atau mengubah
  data pemilik. Kolomnya sudah ada (`active`, `archived_at`).
- Tidak ada hard delete lewat UI. RLS `pets_staff` secara teknis mengizinkan DELETE,
  tetapi FK `restrict` menahan hewan yang sudah punya riwayat.

---

## 9. Antrean: walk-in, check-in, triase, darurat

### 9.1 Papan antrean

`/admin/antrean` membaca `v_visit_queue` untuk hari ini (WIB). View hanya berisi
status:

`checked_in, triaged, in_exam, treatment, awaiting_payment`.

Urutan:

1. `priority = true` lebih dulu.
2. Lalu `queue_number` terkecil.

UI memisahkan “Jalur darurat” dan “Antrean reguler”. Waktu tunggu dihitung dari
`checked_in_at`; tampil dalam menit/jam.

### 9.2 Dua pintu masuk

```mermaid
flowchart TD
  A["/admin/antrean"] --> B{"Sumber pasien"}
  B -- Walk-in --> C["Pilih owner dan pet, dokter opsional, keluhan, prioritas"]
  C --> D{"Keluhan darurat dan prioritas false?"}
  D -- ya --> D1["Tolak: tandai prioritas"]
  D -- tidak --> E["createWalkInVisit status checked_in + nomor max+1"]
  B -- Booking --> F["Pilih dari v_confirmed_visits"]
  F --> G{"Transisi confirmed→checked_in legal?"}
  G -- tidak --> G1["Tolak: sudah check-in / status tidak memungkinkan"]
  G -- ya --> H["assignQueueNumber + update checked_in"]
  E --> I["Audit visit.create"]
  H --> J["Audit visit.check_in"]
  I --> K["Papan darurat + reguler"]
  J --> K
```

**Walk-in**

- Wajib memilih pasangan pemilik + hewan; server memeriksa `pet.owner_id`.
- Dokter opsional; layanan `null`; `scheduled_at` `null`.
- Status langsung `checked_in`, `source = walk_in`.
- Nomor antrean: `max(queue_number) + 1` untuk `queue_date` hari ini, retry hingga 5
  kali pada `23505`.
- `checked_in_at` diisi sekarang.
- Audit `visit.create`.

**Check-in booking**

- Sumber: `v_confirmed_visits` (status `confirmed`).
- Status harus bisa bertransisi ke `checked_in` (dari `confirmed`; `booked` juga legal
  di state machine, tetapi daftar UI hanya `confirmed`).
- Nomor antrean dialokasikan dengan pola yang sama.
- `priority` digabung: `priority form || priority lama` (tidak bisa menurunkan
  prioritas).
- Keluhan baru hanya menimpa jika diisi.
- Audit `visit.check_in`.

Dua edge yang perlu diingat:

- `assertPriorityRequired` saat check-in hanya memeriksa keluhan yang diketik di form,
  bukan `visit.chief_complaint` lama. Booking dengan keluhan darurat masih bisa
  check-in tanpa prioritas; triase akan menolak sampai prioritas ditandai.
- `assignQueueNumber` meng-update nomor sebelum status. Jika update status gagal,
  nomor bisa sudah terpakai pada kunjungan yang belum check-in. Belum ada transaksi.

### 9.3 Aturan darurat

`PRIORITY_TRIGGERS` (substring, case-insensitive):

`kejang`, `sesak`, `perdarahan`, `pendarahan`, `gagal napas`, `pingsan`, `syok`,
`demam tinggi`, `luka bakar`.

- Jika keluhan mengandung salah satu trigger, `priority` **wajib** `true`.
- `assertPriorityRequired` menolak dengan pesan “Keluhan ini termasuk darurat.
  Tandai prioritas.”
- Pasien prioritas boleh melompat `checked_in → in_exam` tanpa `triaged`.
- Lompatan itu hanya legal jika `priority = true`; server tetap memvalidasi.

### 9.4 Triase

```mermaid
flowchart TD
  A["Buka form triase"] --> B{"Peran klinis?"}
  B -- tidak --> B1["Tolak"]
  B -- ya --> C["zod triageSchema"]
  C --> D{"Valid?"}
  D -- tidak --> D1["Field errors"]
  D -- ya --> E["getVisit"]
  E --> F{"Status checked_in atau triaged?"}
  F -- tidak --> F1["Tolak"]
  F -- ya --> G["assertPriorityRequired"]
  G --> H["insert vitals"]
  H --> I{"Status checked_in?"}
  I -- ya --> J["update status triaged"]
  I -- tidak --> K["update priority saja"]
  J --> L["Audit vitals.record + visit.transition"]
  K --> L
```

Rentang tanda vital (sesuai CHECK `vitals`):

| Field | Wajib | Rentang |
|---|---|---|
| Suhu | ✅ | 20–50 °C |
| Denyut jantung | ✅ | 1–999 bpm |
| Frekuensi napas | ✅ | 1–999 / menit |
| Berat | ✅ | 0,01–200 kg |
| BCS | ✅ | 1–9 |
| Membran mukosa | ❌ | maks. 60 karakter |
| CRT | ❌ | 0,1–5,0 detik |
| Skala nyeri | ❌ | 0–4 |
| Catatan | ❌ | maks. 300 karakter |

Catatan:

- Triase hanya untuk `checked_in` atau `triaged`. Jika sudah `triaged`, menyimpan
  vital lagi tidak mengubah status.
- Hanya owner/admin/vet/paramedis.
- Berat dari triase disimpan di `vitals`, **tidak** otomatis memperbarui
  `pets.weight_kg` atau `pet_weights`.
- Audit `vitals.record`; audit `visit.transition` hanya jika status berpindah dari
  `checked_in`.

### 9.5 Panggil dan transisi lain

Tombol transisi dihitung dari `availableTransitions(status, role, priority)`:

- Resepsionis bisa “Panggil” (`checked_in → triaged`) tanpa mengisi vital. Ini
  sengaja: panggilan antrean dan triase klinis adalah dua aksi berbeda.
- Dokter/paramedis bisa memeriksa, tindakan, dan menyelesaikan pemeriksaan.
- Batal, tidak datang, jadwal ulang, lunas, dan selesai boleh resepsionis.
- Owner/admin bisa semua.

---

## 10. Siklus hidup kunjungan

### 10.1 State machine

```mermaid
stateDiagram-v2
  [*] --> booked
  booked --> confirmed
  booked --> checked_in
  booked --> cancelled
  booked --> no_show
  booked --> rescheduled
  confirmed --> checked_in
  confirmed --> cancelled
  confirmed --> no_show
  confirmed --> rescheduled
  checked_in --> triaged
  checked_in --> in_exam: priority true
  checked_in --> cancelled
  triaged --> in_exam
  triaged --> cancelled
  in_exam --> treatment
  in_exam --> awaiting_payment
  in_exam --> cancelled
  treatment --> awaiting_payment
  treatment --> in_exam
  awaiting_payment --> paid
  awaiting_payment --> cancelled
  paid --> completed
  no_show --> rescheduled
  rescheduled --> booked
  rescheduled --> cancelled
  completed --> [*]
  cancelled --> [*]
```

Catatan:

- `no_show` hanya bisa dari `booked/confirmed` sesuai state machine.
- `rescheduled` hanya dari `booked/confirmed/no_show`; lalu bisa `booked` atau
  `cancelled`.
- `paid` bukan terminal; `completed` terminal.
- `cancelled` terminal.
- Status yang sama (`paid → paid`) ditolak.

### 10.2 Titik masuk status

| Titik masuk | Status awal | Sumber |
|---|---|---|
| Konfirmasi booking publik | `confirmed` | `source = public` |
| Walk-in | `checked_in` | `source = walk_in` |
| Insert klien lewat RLS (belum ada UI) | `booked` | `source = internal` |
| Kunjungan internal lain (belum ada UI) | `booked` | `source = internal` |

### 10.3 Aksi transisi di server

```mermaid
flowchart TD
  A["Klik tombol transisi"] --> B["getVisit"]
  B --> C["requiredRoles(from, to)"]
  C --> D{"Peran user termasuk?"}
  D -- tidak --> D1["Peran Anda tidak boleh melakukan aksi ini"]
  D -- ya --> E["assertTransition(from, to, priority)"]
  E --> F{"Legal?"}
  F -- tidak --> F1["Transisi from → to tidak diizinkan"]
  F -- ya --> G["updateVisit + patch waktu"]
  G --> H["Audit visit.transition"]
```

Patch waktu:

- `in_exam` → `started_at = now`.
- `awaiting_payment` → `finished_at = now`.
- `cancelled` → `cancellation_reason = "Dibatalkan dari antrean"` (belum ada input
  alasan kustom).

### 10.4 Peran per transisi

| Tujuan | Peran minimum | Catatan |
|---|---|---|
| `triaged` | Semua staf | “Panggil”; triase vital aksi terpisah |
| `cancelled`, `no_show`, `rescheduled` | owner/admin/resepsionis | — |
| `paid`, `completed` | owner/admin/resepsionis | `paid` wajib lewat Kasir: invoice harus lunas (guard server + trigger DB); `completed` hanya dari `paid` |
| `awaiting_payment` dari `in_exam`/`treatment` | owner/admin/vet/paramedis | Klinis |
| `awaiting_payment` dari status lain | owner/admin/resepsionis | Jarang; tetap divalidasi state machine |
| `in_exam`, `treatment` | owner/admin/vet/paramedis | — |

### 10.5 Gap yang perlu diketahui

- Kunjungan tidak bisa lagi ditandai `paid` tanpa invoice lunas. Guard ada di
  Server Action `/admin/antrean` (pesan ramah) dan trigger `visits_guard_paid`
  (menolak `23514` walau UI dilewati). Invoice lunas pada kunjungan
  `awaiting_payment` otomatis memindahkan kunjungan ke `paid`.
- `awaiting_payment` tidak termasuk indeks unik slot
  `visits_doctor_slot_unique`, sehingga slot dokter dilepas saat status ini. Ini
  disengaja agar slot berikutnya bisa dipakai, tetapi perlu diingat saat audit.
- Belum ada UI untuk mengubah `scheduled_at` saat `rescheduled`; status berubah,
  jadwal tidak.

---

## 11. Portal klien

### 11.1 Shell dan navigasi

`/portal` memakai layout mobile-first selebar `max-w-md`:

- Header: logo, nama klinik, tombol “Keluar” (`signOut`).
- Navigasi bawah: Beranda, Booking, Riwayat, Tagihan, Akun.
- Proxy melindungi `/portal`; layout portal sendiri tidak memanggil `getSession`.

### 11.2 Isi

| Halaman | Isi | Status |
|---|---|---|
| `/portal` | Sapaan “Budi Santoso”, kunjungan berikutnya, 3 hewan contoh, vaksin jatuh tempo, tagihan terbuka | 🟡 data contoh |
| `/portal/booking` | Penjelasan fitur | 🧭 placeholder M3 |
| `/portal/riwayat` | Timeline, kartu vaksin, resep | 🧭 placeholder M3 |
| `/portal/tagihan` | Daftar tagihan milik klien; tautan ke detail | ✅ |
| `/portal/tagihan/[invoiceId]` | Item, total/terbayar/sisa, QRIS statis bila dikonfigurasi | ✅ |
| `/portal/akun` | Ubah WA, tambah/arsip hewan, tombol Keluar | 🟡 hanya logout yang berfungsi |
| Section tidak dikenal | 404 | ✅ |

Beranda portal menampilkan label “Data contoh · belum tersambung ke database”.
Jangan menganggap angka/hewan di sana berasal dari RLS.

### 11.3 Yang sudah disiapkan untuk portal nyata

- `owner_users` menautkan user ke `owners`.
- RLS `owners_self_read`, `pets_owner_read`, `visits_owner_read`,
  `prescriptions_read`, `invoices_read`, dll.
- `visits_owner_book` mengizinkan klien insert kunjungan `booked` untuk hewannya.
- `pets_owner_update` mengizinkan klien mengubah hewannya.
- Belum ada Server Action portal untuk booking, riwayat, tagihan, atau profil.

---

## 12. Rekam medis, diagnosis, tindakan, dosis

**Status: ✅ UI `/admin/medis` + RLS + trigger append-only (M1.4).**

### 12.1 SOAP append-only

Tabel `medical_records`: `subjective`, `objective`, `assessment`, `plan`,
`follow_up_on`, `author_id`, `supersedes_id`, `superseded_at`, `superseded_by`.

```mermaid
flowchart TD
  A["Dokter insert medical_records"] --> B{"supersedes_id?"}
  B -- tidak --> C["Baris baru disimpan"]
  B -- ya --> D["Trigger mark_superseded"]
  D --> E{"Baris lama ada dan belum superseded?"}
  E -- tidak --> E1["Raise exception"]
  E -- ya --> F["Set superseded_at + superseded_by"]
  F --> C
  C --> G["Trigger guard menolak UPDATE/DELETE"]
```

Aturan:

- INSERT hanya `vet`, dan `author_id` harus `auth.uid()`.
- SELECT hanya `vet` dan `paramedic`.
- Tidak ada policy UPDATE/DELETE.
- `medical_record_guard()`:
  - DELETE ditolak.
  - UPDATE hanya boleh mengubah `superseded_at`/`superseded_by`; kolom klinis
    tidak boleh berubah.
  - Baris yang sudah superseded tidak bisa diubah lagi.
- `mark_superseded()` menandai baris lama saat revisi baru dibuat.
- Tidak ada endpoint “hapus rekam medis”; koreksi = revisi.

### 12.2 Diagnosis dan tindakan

- `diagnoses`: FK ke `medical_records`, `code`, `name`, `is_primary`, `notes`.
  RLS: baca vet/paramedis; tulis vet.
- `treatments`: FK ke `medical_records`, `name`, `notes`, `performed_by`,
  `performed_at`. RLS: baca/tulis vet/paramedis.
- Sejak migrasi `0016_append_only_diagnoses_treatments.sql`, `diagnoses` dan
  `treatments` punya trigger append-only: UPDATE/DELETE ditolak (SQLSTATE 23001).
- Tindakan yang teksnya menyebut alergen aktif wajib dikonfirmasi lewat checkbox;
  server menolak bila `confirm_allergy` tidak dikirim.

### 12.3 Resep dan approval dosis

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> final: semua item approved + approver vet
  final --> dispensed: serahkan obat
  draft --> cancelled
  final --> cancelled
  dispensed --> [*]
  cancelled --> [*]
```

Aturan DB:

- `prescriptions.status`: `draft, final, dispensed, cancelled`.
- `prescription_items` menyimpan:
  - `calculated_dose_mg` — saran sistem, **bukan keputusan**.
  - `approved_dose_mg` + `approved_by` + `approved_at` — yang dipakai.
  - `quantity`, `frequency`, `duration_days`, `instructions`.
- Trigger `check_dose_approver`:
  - `approved_by` harus dokter aktif (`app.is_vet`).
  - `approved_dose_mg` tidak boleh diisi tanpa `approved_by`.
- Trigger `require_approved_doses`:
  - Resep tidak bisa `final` jika kosong.
  - Semua item harus punya `approved_dose_mg` dan `approved_by`.
- RLS: hanya `vet` yang boleh menulis resep/item; baca juga untuk
  owner/admin/paramedis/resepsionis dan pemilik hewan.
- Domain `dose.ts` menghitung `mg`, `ml`, dan `cappedByMax`; hasilnya hanya saran.
- Belum ada UI, belum ada pemotongan stok otomatis saat `dispensed`.

### 12.4 Peringatan alergi

- Detail pasien menampilkan banner merah jika ada alergi `berat`.
- Ini sudah berfungsi sebagai peringatan visual.
- Alur “blokir/peringatkan saat meresepkan” belum ada karena UI resep belum ada.
- Nanti: sebelum item resep dibuat, cek `pet_allergies` aktif; alergi berat harus
  dikonfirmasi ulang.

---

## 13. Farmasi, stok, dan FIFO

**Status: ✅ UI + Server Action + RPC + RLS/audit; `/admin/farmasi` berfungsi untuk stok, batch, expiry, min stock, penerimaan, dan penyesuaian.**

### 13.1 Model

- `drugs`: master obat, bentuk sediaan, kekuatan, satuan, `min_stock`.
- `drug_batches`: satu kiriman/batch, `quantity_received` (jumlah yang pernah masuk),
  `expiry_date`, `unit_cost`, supplier.
- `stock_movements`: ledger append-only; tipe `in, out, return, expired, disposal, adjustment`.
  Penyesuaian memakai `adjustment_sign` (+1/−1) dan alasan wajib.
- Stok berjalan **tidak disimpan**; dihitung dari ledger.
- `0020_inventori.sql` menyediakan RPC atomik `receive_drug_batch` dan
  `adjust_stock`; penerimaan/penyesuaian diaudit dari `/admin/farmasi`.

```mermaid
flowchart TD
  A["Butuh keluar obat"] --> B["allocateFifo(batches, qty, asOf)"]
  B --> C{"Stok cukup?"}
  C -- tidak --> C1["InsufficientStockError"]
  C -- ya --> D["Insert stock_movements out per batch"]
  D --> E["Trigger check_stock_available lock batch"]
  E --> F{"Remaining cukup?"}
  F -- tidak --> F1["check_violation: stok tidak cukup"]
  F -- ya --> G["Baris ledger tersimpan"]
  G --> H["v_batch_remaining / v_drug_stock dihitung"]
```

### 13.2 Aturan trigger

`check_stock_available()`:

- Lock baris batch (`for update`) agar dua transaksi tidak lolos bersamaan.
- Hitung remaining dari ledger.
- Tolak `out/expired/disposal` jika remaining < quantity.
- `expired/disposal` wajib punya `reason` tidak kosong.
- `in/return` menambah; `out/expired/disposal` mengurangi.

`stock_movements` append-only: UPDATE/DELETE ditolak.

### 13.3 View

| View | Isi |
|---|---|
| `v_batch_remaining` | Sisa per batch dari ledger |
| `v_drug_stock` | Total stok per obat, hanya batch belum kedaluwarsa; `is_low` |
| `v_expiring_batches` | Batch sisa > 0 yang kedaluwarsa dalam 60 hari |

Catatan:

- `v_drug_stock.is_low` memakai `stock <= min_stock`. Obat dengan `min_stock = 0`
  dan stok 0 juga dianggap low.
- Tipe `adjustment` memakai `adjustment_sign`: +1 menambah dan −1 mengurangi.
  Trigger menolak alasan kosong serta pengurangan yang membuat sisa batch negatif.
- `fifo.ts` mengurutkan batch berdasarkan tanggal kedaluwarsa, lalu `received_at`;
  batch yang sudah kedaluwarsa pada `asOf` dilewati; jika kurang, melempar
  `InsufficientStockError`.
- UI penerimaan, penyesuaian, peringatan stok minimum, batch hampir kedaluwarsa,
  dan ledger terbaru tersedia di `/admin/farmasi`. Akses dibatasi untuk
  owner/admin/dokter/paramedis; aksi tulis memakai Server Action + RPC dan audit.

---

## 14. Kasir, invoice, pembayaran, webhook

**Status: ✅ berfungsi (M1.7) untuk invoice, pembayaran manual, dan struk 58/80/A5.
QRIS dinamis, refund, dan webhook masih 📦 (M3).**

### 14.1 Invoice dari kunjungan

- Satu kunjungan hanya boleh punya **satu invoice aktif**. Invoice `void` tidak
  dihitung, sehingga invoice pengganti boleh dibuat. Dijaga indeks unik parsial
  `invoices_visit_active_unique`.
- Nomor invoice `INV-YYYYMMDD-NNNN` dari `invoice_number_seq` (tanggal WIB).
- `create_invoice_from_visit(uuid)` security definer, hanya owner/admin/resepsionis
  aktif, dan hanya untuk kunjungan `in_exam`, `treatment`, atau `awaiting_payment`.
  Seluruh pembuatan invoice + item berjalan dalam satu transaksi.
- Item yang ditarik:
  - **Layanan** kunjungan: harga `service_prices` yang berlaku hari ini
    (`valid_from <= current_date` dan `valid_to` null/≥ hari ini).
  - **Tindakan**: item masuk dengan harga 0 karena `treatments` belum punya kolom
    tarif. Kasir dapat mengisi harga/jumlah sebelum pembayaran.
  - **Obat**: hanya dari resep berstatus `dispensed`; harga snapshot memakai
    `drug_batches.unit_cost` batch terakhir. Master obat belum punya harga jual.
- Harga disimpan sebagai snapshot di `invoice_items`, bukan mengambil harga
  terkini saat struk dicetak. Semua nominal `bigint` rupiah lewat `money.ts`.
- `invoice_items.line_total` dihitung otomatis (`unit_price * quantity - discount`).
  Trigger `sync_invoice_items` menjaga `invoices.subtotal` sama dengan jumlah item
  dan menghitung ulang `total = subtotal - discount + tax`.
- `invoices.status`: `draft, issued, partial, paid, void`. Invoice baru berstatus
  `issued`. Total 0 diperbolehkan (mis. hanya tindakan tanpa tarif), tetapi
  pembayaran baru mungkin setelah kasir mengisi harga item.
- Item hanya bisa diubah sebelum pembayaran pertama. Trigger `guard_invoice_items`
  mengunci item setelah ada `payments` pending/confirmed atau invoice paid/void.
- `paid_amount` **tidak boleh** diubah manual; trigger `guard_invoice_paid`
  membandingkannya dengan jumlah `payments` confirmed. Status `paid` wajib punya
  pembayaran yang menutup total. Total invoice yang sudah lunas/void juga terkunci.

### 14.2 Pembayaran

- `record_invoice_payment(invoice_id, amount, method, notes, idempotency_key)`
  security definer, hanya owner/admin/resepsionis aktif. Nominal > 0 dan tidak
  boleh melebihi sisa tagihan; metode `cash/transfer/qris` (DB juga menerima
  `card`, tetapi UI/domain hanya mengekspos tiga metode pertama).
- Pembayaran disimpan sebagai baris `payments` berstatus `confirmed` dengan
  `idempotency_key` unik. Trigger `sync_invoice_payment` menghitung ulang
  `paid_amount` dan status invoice.
- Bila pembayaran melunasi invoice pada kunjungan `awaiting_payment`, RPC yang sama
  memindahkan kunjungan ke `paid` dalam transaksi itu juga. Trigger
  `guard_visit_paid` menolak kunjungan `paid` tanpa invoice lunas, termasuk bila
  update dilakukan langsung lewat SQL.
- UI `/admin/kasir/[id]`: form pembayaran default sebesar sisa, metode
  tunai/transfer/QRIS, catatan opsional, dan riwayat pembayaran. Pembayaran
  sebagian mengubah status invoice menjadi `partial`.
- Aksi sensitif menulis audit: `invoice.create`, `invoice.item_add`,
  `invoice.item_update`, `invoice.item_remove`, `payment.create`.
- Refund dan void invoice belum punya UI; saat ditambahkan, refund harus menjadi
  baris baru, bukan DELETE.

### 14.3 Struk 58 mm / 80 mm / A5

- Route `/admin/kasir/[id]/struk?format=58|80|a5`, hanya owner/admin/resepsionis.
- Format tidak dikenal jatuh ke 58 mm. `@page` diatur dinamis per format; lebar
  kertas 58 mm, 80 mm, atau 148 mm (A5).
- Isi: identitas klinik dari `clinic_settings`, nomor invoice, tanggal WIB, kasir,
  pemilik/hewan, item + harga snapshot, subtotal/diskon/pajak/total, terbayar,
  sisa, daftar pembayaran confirmed, dan footer struk.
- Sidebar/topbar admin memakai `print:hidden`, sehingga hasil print hanya struk.
  Halaman tetap berada di layout admin agar guard sesi/peran sama.

### 14.4 Provider

| Provider | Perilaku |
|---|---|
| `manual` (default) | `createCharge` mengembalikan instruksi tunai/transfer; `getCharge`/`verifyWebhook` tidak didukung |
| `qris-static` | Satu gambar QRIS opsional; nominal diketik klien; tidak ada webhook. Jika URL belum diisi, portal mengarahkan bayar di kasir |
| `midtrans`, `xendit` | Belum diimplementasikan; registry melempar error |
| `fonnte`, `waba` (notifikasi) | Belum diimplementasikan |

Sumber kebenaran status pembayaran adalah tabel `payments`, bukan provider.

Untuk QRIS statis, klien memindai QR klinik dan mengetik nominal persis sisa tagihan.
Kasir mencocokkan nominal, waktu, nama pengirim, dan nama merchant pada mutasi rekening,
lalu mencatat metode `qris` melalui Kasir. Klien tidak dapat menandai invoice lunas.

### 14.5 Webhook

- Tabel `webhook_events`: `provider`, `provider_event_id`, `payload`, status
  `received/processed/failed/ignored`, waktu.
- Unique `(provider, provider_event_id)` → idempotent.
- Belum ada route handler `/api/webhook`; belum ada verifikasi signature.
- Saat gateway ditambahkan: verifikasi → insert `webhook_events` → proses → update
  status.

---

## 15. Notifikasi WhatsApp dan outbox

**Status: 📦 domain + skema; worker/consumer belum ada di repo.**

### 15.1 Alur yang dimaksud

```mermaid
flowchart TD
  A["Fitur butuh kirim WA"] --> B["Insert notification_outbox<br/>status pending"]
  B --> C["Worker claim<br/>belum ada di repo"]
  C --> D["Provider.sendText / sendTemplate"]
  D --> E{"Sukses?"}
  E -- ya --> F["markSent + notification_logs"]
  E -- tidak --> G["markFailed + retryAt"]
  G --> H{"Attempts habis?"}
  H -- ya --> I["dead"]
  H -- tidak --> C
```

### 15.2 Model

- `notification_outbox`:
  - `idempotency_key` unik.
  - `to_phone`, `template_key`, `body`, `payload`.
  - `ref_type`, `ref_id`.
  - `status`: `pending, processing, sent, failed, dead`.
  - `attempts`, `max_attempts` (default 5), `scheduled_at`, `locked_at`,
    `locked_by`, `last_error`, `sent_at`.
- `notification_logs`: append-only; status `queued, sent, delivered, read, failed`.
- `notification_templates`: key, channel, title, body, active.
- RLS: staf owner/admin/resepsionis bisa baca outbox/log; semua staf bisa insert
  outbox/log. **Tidak ada policy UPDATE** untuk outbox; hanya `service_role` yang
  boleh mengubah status.
- Index `notification_outbox_pick_idx` untuk `scheduled_at` pada status
  `pending/failed`; index ref untuk pelacakan.

### 15.3 Retry

`processOutbox()` di `src/lib/notifications/outbox.ts`:

- `claim(now, limit)` mengambil pesan jatuh tempo dan menandainya `processing`.
- Mengirim lewat `provider.sendText` (belum memakai template/document).
- Sukses → `markSent`.
- Gagal → `markFailed` dengan `retryAt`.
- Delay: `[60, 300, 900, 3600]` detik.
- Jika `attempts >= maxAttempts` atau delay habis → `dead`.
- Hasil: `{ sent, retried, dead }`.

Catatan:

- Belum ada implementasi `OutboxStore` yang menulis ke Supabase, belum ada worker
  process, dan belum ada halaman pengingat.
- Provider default `mock` menyimpan pesan di memori; `openwa` membutuhkan
  `WA_WORKER_URL` + `WA_WORKER_TOKEN`.
- ADR 0003 menegaskan: nomor khusus, tanpa broadcast massal, worker di Railway/VPS
  karena butuh Chromium.

---

## 16. Vaksinasi, rawat inap, grooming

**Status: 📦 skema + view; UI masih placeholder M2.**

### 16.1 Vaksinasi

- `vaccine_programs`: kode, nama, spesies, `booster_interval_days`, core/active.
- `vaccinations`: hewan, program, kunjungan, batch, tanggal, pemberi, sertifikat.
- Trigger `set_vaccine_due`: jika `next_due_on` kosong, isi
  `administered_on + booster_interval_days`.
- View `v_pet_vaccine_due`: tanggal booster terakhir per hewan/program + sisa hari.
- Belum ada UI, kartu vaksin PDF, atau pengingat H-3/H+1.

### 16.2 Rawat inap/penitipan

- `kennels`: kode, jenis `inap/penitipan/isolasi`, kapasitas.
- `boarding_stays.status`: `active, discharged, cancelled`.
- `boarding_logs`: catatan harian `note/feeding/medication/vitals/photo`,
  append-only.
- Belum ada UI peta kandang, check-in/check-out, atau kabar harian ke pemilik.

### 16.3 Grooming

- `grooming_bookings.status`: `booked, in_progress, done, cancelled, no_show`.
- Punya `groomer_id`, `scheduled_at`, `price`, `invoice_id`.
- Tidak ada trigger status atau invoice otomatis.
- Belum ada UI.

---

## 17. RLS, grant, dan audit

### 17.1 Gerbang akses

```mermaid
flowchart TD
  A["Request Data API"] --> B["GRANT skema/tabel"]
  B --> C{"RLS aktif?"}
  C -- tidak --> C1["Akses tabel penuh"]
  C -- ya --> D["Evaluasi policy"]
  D --> E{"auth.uid() staf aktif?"}
  E -- ya --> F["app.is_staff / has_role"]
  E -- tidak --> G{"owner_users?"}
  G -- ya --> H["app.owns_pet / current_owner_id"]
  G -- tidak --> I["0 baris / ditolak"]
  F --> J["Akses sesuai peran"]
  H --> K["Hanya data sendiri"]
```

- `app.current_staff_role()` hanya mengembalikan peran jika staf `active`.
- `app.is_staff()`, `app.has_role()`, `app.current_owner_id()`, `app.owns_pet()`.
- Semua tabel public mengaktifkan RLS. Tabel baru setelah 0008 harus
  `ENABLE ROW LEVEL SECURITY` sendiri (contoh 0012).
- Project Supabase tidak memberi GRANT otomatis; `0010_grants.sql` memberi akses
  tabel ke `authenticated` dan `service_role`, lalu policy yang membatasi.
- Anon hanya mendapat:
  - `select` pada `services` aktif;
  - `insert` pada `booking_requests` dengan status `pending`;
  - `select` pada empat view booking publik (`v_public_doctors`,
    `v_public_schedule`, `v_public_time_off`, `v_public_booked_slots`).

### 17.2 Ringkasan policy per area

| Area | Staf | Klien | Anon |
|---|---|---|---|
| `staff` | Baca diri sendiri; owner/admin baca semua; owner/admin kelola | — | — |
| `owners` | Semua staf baca; tulis owner/admin/resepsionis | Baca/ubah miliknya | — |
| `owner_users` | Baca diri; owner/admin kelola | Baca miliknya | — |
| `pets` | Semua staf baca/tulis | Baca/ubah miliknya | — |
| `pet_weights/allergies/conditions` | Baca staf; tulis klinis (owner/admin/vet/paramedis) | Baca miliknya | — |
| `services` | Baca semua; tulis owner/admin | — | Baca yang aktif |
| `doctor_schedules` | Baca semua; tulis owner/admin | — | — |
| `staff_time_off` | Baca staf; tulis owner/admin | — | — |
| `visits` | Semua staf | Baca miliknya; insert `booked` | — |
| `vitals` | Baca owner/admin/vet/paramedis; tulis sama | Baca miliknya | — |
| `medical_records` | Baca vet/paramedis; insert vet | — | — |
| `diagnoses` | Baca vet/paramedis; tulis vet | — | — |
| `treatments` | Baca/tulis vet/paramedis | — | — |
| `drugs/batches` | Baca/tulis owner/admin/vet/paramedis | — | — |
| `stock_movements` | Baca/insert owner/admin/vet/paramedis | — | — |
| `prescriptions` | Baca owner/admin/vet/paramedis/resepsionis; tulis vet | Baca miliknya | — |
| `prescription_items` | Baca per resep; tulis vet | Baca miliknya | — |
| `invoices/invoice_items/payments` | Baca/tulis owner/admin/resepsionis | Baca miliknya | — |
| `vaccinations` | Baca staf; tulis klinis | Baca miliknya | — |
| `boarding_stays` | Baca staf; tulis semua staf | Baca miliknya | — |
| `boarding_logs` | Baca staf; insert staf | Baca miliknya | — |
| `grooming_bookings` | Baca staf; tulis owner/admin/resepsionis/paramedis | Baca miliknya | — |
| `booking_requests` | Baca semua; insert/update owner/admin/resepsionis | — | Insert `pending` |
| `notification_outbox` | Baca owner/admin/resepsionis; insert semua staf | — | — |
| `notification_logs` | Baca owner/admin/resepsionis; insert staf | — | — |
| `notification_templates` | Baca staf; tulis owner/admin | — | — |
| `audit_logs` | Baca owner/admin; insert actor sendiri | — | — |
| `clinic_settings` | Baca semua auth; tulis owner/admin | — | — |

Catatan:

- `notification_outbox` sengaja tanpa policy UPDATE; worker memakai `service_role`.
- View publik booking memakai *security definer* (hanya kolom terpilih) supaya anon
  tidak perlu akses ke `staff`/`visits`. Supabase Advisor menandainya; ini diterima
  sadar.
- View `v_patient_directory`, `v_visit_queue`, `v_confirmed_visits`,
  `v_batch_remaining`, `v_drug_stock`, `v_expiring_batches`, `v_pet_vaccine_due`
  memakai `security_invoker = true` agar RLS tabel dasar tetap berlaku.

### 17.3 Audit

`writeAudit()` menulis ke `audit_logs` (append-only). Jika audit gagal, aksi utama
tetap tersimpan dan error hanya muncul di log server.

Audit yang **sudah** ditulis:

| Action | Entity | Aktor | Kapan |
|---|---|---|---|
| `client.signup` | `owners` | klien | Trigger signup, termasuk alasan gagal taut |
| `owner.create` | `owners` | staf | Tambah pemilik |
| `pet.create` | `pets` | staf | Tambah hewan |
| `pet.update` | `pets` | staf | Ubah hewan |
| `pet_allergy.create` | `pet_allergies` | staf klinis | Tambah alergi |
| `pet_condition.create` | `pet_conditions` | staf klinis | Tambah kondisi |
| `schedule.create` | `doctor_schedules` | owner/admin | Tambah template jadwal |
| `schedule.toggle` | `doctor_schedules` | owner/admin | Aktif/nonaktif |
| `time_off.create` | `staff_time_off` | owner/admin | Tambah cuti |
| `time_off.delete` | `staff_time_off` | owner/admin | Hapus cuti |
| `booking.decide` | `booking_requests` | owner/admin/resepsionis | Konfirmasi/tolak/batal |
| `visit.create` | `visits` | resepsionis | Walk-in dan konfirmasi booking |
| `visit.check_in` | `visits` | resepsionis | Check-in booking |
| `visit.transition` | `visits` | sesuai peran | Perubahan status |
| `vitals.record` | `vitals` | vet/paramedis | Simpan triase |
| `medical_record.create` / `.supersede` | `medical_records` | vet | SOAP baru / revisi |
| `diagnosis.create` | `diagnoses` | vet | Diagnosis |
| `treatment.create` | `treatments` | vet/paramedis | Tindakan |
| `prescription.create` / `.finalize` / `.dispense` | `prescriptions` | vet (dispense: vet/paramedis) | Resep, finalisasi, serah obat |
| `prescription_item.create` / `.approve` | `prescription_items` | vet | Item & approval dosis |
| `invoice.create` | `invoices` | owner/admin/resepsionis | Buat invoice dari kunjungan |
| `invoice.item_add` / `.item_update` / `.item_remove` | `invoice_items` | owner/admin/resepsionis | Ubah item sebelum pembayaran |
| `payment.create` | `payments` | owner/admin/resepsionis | Catat pembayaran |

Belum ada audit untuk: login/logout, pembacaan data, penyesuaian stok manual,
vaksinasi, boarding, grooming, dan perubahan pengaturan.

---

## 18. Kumpulan kasus gagal dan pesan

### 18.1 Auth

| Kasus | Perilaku |
|---|---|
| Supabase belum dikonfigurasi | Mode demo; login/daftar nonaktif |
| Email/password salah | “Email atau kata sandi salah.” |
| Sesi kedaluwarsa | Proxy redirect `/masuk?next=...` |
| Klien buka `/admin` | Layout redirect `/portal` |
| Klien coba aksi staf | `guardStaff` menolak; RLS juga menolak |
| Nama < 2 karakter | “Nama minimal 2 karakter” |
| Telepon tidak valid | “Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890” |
| Email sudah terdaftar | “Email sudah terdaftar. Silakan masuk.” |
| Rate limit email | “Batas pengiriman email tercapai…” |
| Password < 8 / > 72 | Field error |
| Konfirmasi email aktif | Akun dibuat, belum masuk portal |
| Nomor sudah tertaut | Akun dibuat, tidak ada owner; audit `owner_already_linked` |
| Email pemilik lama beda | Akun dibuat, tidak ada owner; audit `email_mismatch` |

### 18.2 Booking publik

| Kasus | Perilaku |
|---|---|
| Tanggal lampau | “Tanggal sudah lewat. Pilih hari lain.” |
| > 60 hari | “Booking maksimal 60 hari ke depan.” |
| Tanggal tidak nyata (`2026-02-30`) | “Tanggal tidak valid.” |
| Tidak ada slot | “Tidak ada slot kosong pada tanggal ini.” |
| Dokter tidak praktik | “Tidak praktik pada tanggal ini.” |
| Jam tidak ada di jadwal | “Jam tersebut tidak ada pada jadwal dokter.” |
| Slot sudah terisi | “Jam tersebut sudah terisi. Pilih waktu lain.” |
| Slot baru saja diambil | “Slot tersebut baru saja diambil orang lain…” |
| Slot lewat / < 30 menit | “Waktu tersebut sudah lewat…” |
| Telepon tidak valid | “Nomor telepon tidak valid…” |
| Spesies tidak valid | “Spesies tidak valid” |
| Nama hewan < 2 | “Nama hewan minimal 2 karakter” |
| Layanan bukan UUID | “Layanan tidak valid” |
| Referensi bentrok | Retry sekali; jika tetap gagal, pesan gagal |
| Supabase mati | “Booking online belum tersedia…” |
| Jadwal korup | “Jadwal dokter belum lengkap…” |

### 18.3 Jadwal

| Kasus | Perilaku |
|---|---|
| Bukan owner/admin | “Peran Anda tidak boleh melakukan aksi ini.” |
| Hari di luar 0–6 | “Hari tidak valid” |
| Jam bukan HH:MM | “Jam mulai/selesai harus HH:MM” |
| Selesai ≤ mulai | “Jam selesai harus setelah jam mulai” |
| Slot < 5 / > 240 | “Durasi slot harus antara 5 dan 240 menit” |
| Cuti selesai ≤ mulai | “Waktu selesai harus setelah waktu mulai” |
| Hapus cuti yang sudah tidak ada | “Jam libur sudah tidak ada.” |
| Rule/ cuti bertumpuk | Tidak dicegah; bisa menghasilkan slot ganda |
| Cuti ditambah setelah ada booking | Booking lama tidak batal; slot baru diblokir |

### 18.4 Pasien

| Kasus | Perilaku |
|---|---|
| Telepon duplikat | “Nomor telepon sudah terdaftar.” |
| Bukan peran penulis owner | “Peran Anda tidak boleh melakukan aksi ini.” |
| Hewan bukan milik owner | “Hewan tidak ditemukan” / ownership error |
| Berat ≤ 0 / > 200 | “Berat harus antara 0,01 dan 200 kg” |
| Tanggal lahir masa depan | “Tanggal tidak boleh di masa depan” |
| Bukan peran klinis tambah alergi | Ditolak guard + RLS |
| Cari karakter aneh | Dibersihkan; tidak error |
| Lebih dari 100 hasil | Dipotong 100 |
| Hewan diarsipkan | Tidak muncul di daftar/dropdown |

### 18.5 Antrean & triase

| Kasus | Perilaku |
|---|---|
| Walk-in tanpa owner/pet | “Pilih pemilik dan hewan lebih dulu.” |
| Pet bukan milik owner | Ditolak |
| Keluhan darurat tanpa prioritas | “Keluhan ini termasuk darurat. Tandai prioritas.” |
| Nomor antrean bentrok | Retry maks. 5; walk-in gagal dengan “Gagal membuat kunjungan. Coba lagi.”, check-in dengan “Gagal check-in. Coba lagi.” |
| Check-in booking yang sudah check-in | “Kunjungan ini sudah check-in atau statusnya tidak memungkinkan.” |
| Triase status salah | “Triase hanya untuk pasien yang sudah check-in atau sedang ditriase.” |
| Suhu di luar 20–50 | “Suhu tubuh 20–50 °C” |
| HR/RR ≤ 0 | “Denyut jantung 1–999 bpm” / “Frekuensi napas 1–999 per menit” |
| BCS di luar 1–9 | “BCS 1–9” |
| CRT di luar 0,1–5 | “CRT 0,1–5,0 detik” |
| Nyeri di luar 0–4 | “Skala nyeri 0–4” |
| Transisi ilegal | “Transisi from → to tidak diizinkan.” |
| Peran tidak cocok | “Peran Anda tidak boleh melakukan aksi ini.” |

---

## 19. Katalog state machine

### 19.1 Kunjungan (`visits.status`)

`booked → confirmed → checked_in → triaged → in_exam → treatment →
awaiting_payment → paid → completed`

Cabang: `cancelled` dari `booked/confirmed/checked_in/triaged/in_exam/awaiting_payment`;
`no_show` hanya dari `booked/confirmed`; `rescheduled` dari `booked/confirmed/no_show`;
darurat `checked_in → in_exam` hanya jika `priority = true`; `treatment ⇄ in_exam`;
`rescheduled → booked/cancelled`.

### 19.2 Booking (`booking_requests.status`)

`pending → confirmed | rejected | cancelled`.

Tidak ada UPDATE untuk mengembalikan ke `pending`.

### 19.3 Resep (`prescriptions.status`)

`draft → final → dispensed`; `draft/final → cancelled`.

### 19.4 Invoice (`invoices.status`)

`draft → issued → partial → paid`; `void` dapat kapan saja (dipertahankan oleh
trigger). Trigger pembayaran hanya menyinkronkan `paid_amount` dan status
`partial/paid/issued/void`.

### 19.5 Pembayaran (`payments.status`)

`pending → confirmed | failed | refunded`.

Hanya `confirmed` dihitung ke invoice.

### 19.6 Outbox (`notification_outbox.status`)

`pending → processing → sent | failed → dead`; `failed` bisa kembali ke
`processing` saat jatuh tempo.

### 19.7 Webhook (`webhook_events.status`)

`received → processed | failed | ignored`.

### 19.8 Rawat inap (`boarding_stays.status`)

`active → discharged | cancelled`.

### 19.9 Grooming (`grooming_bookings.status`)

`booked → in_progress → done`; `booked/in_progress → cancelled | no_show`.

### 19.10 Pergerakan stok (`stock_movements.type`)

`in` (+), `return` (+), `out` (−), `expired` (−), `disposal` (−).
`expired/disposal` wajib `reason`.

---

## 20. Peta file kunci dan perintah

### 20.1 File kunci

| Kebutuhan | File |
|---|---|
| Guard sesi & landing peran | `src/lib/auth/session.ts` |
| Guard Server Action | `src/lib/action.ts` |
| Audit | `src/lib/auth/audit.ts` |
| Proxy Next 16 | `src/proxy.ts` |
| Login/daftar | `src/app/masuk/page.tsx`, `login-form.tsx`, `actions.ts` |
| Logout | `src/app/actions/auth.ts` |
| Landing | `src/app/page.tsx` |
| Booking publik | `src/app/booking/page.tsx`, `forms.tsx`, `actions.ts` |
| Domain jadwal | `src/lib/domain/scheduling.ts` |
| DB jadwal & booking | `src/lib/db/{scheduling,bookings,public-booking}.ts` |
| Jadwal admin | `src/app/admin/jadwal/page.tsx`, `forms.tsx`, `actions.ts` |
| Pasien | `src/app/admin/pasien/page.tsx`, `forms.tsx`, `actions.ts`, `[id]/page.tsx` |
| DB pasien | `src/lib/db/patients.ts` |
| Domain pasien | `src/lib/domain/patient.ts` |
| Antrean admin | `src/app/admin/antrean/page.tsx`, `forms.tsx`, `actions.ts` |
| Domain antrean | `src/lib/domain/queue.ts` |
| State machine kunjungan | `src/lib/domain/visit-status.ts` |
| DB antrean | `src/lib/db/queue.ts` |
| Portal | `src/app/portal/{layout,page,[section]/page}.tsx` |
| Domain uang | `src/lib/domain/money.ts` |
| FIFO | `src/lib/domain/fifo.ts` |
| Dosis | `src/lib/domain/dose.ts` |
| Outbox | `src/lib/notifications/outbox.ts` |
| Provider | `src/lib/providers/**` |
| Migrasi | `supabase/migrations/0001…0015` |
| ADR | `docs/adr/0001…0008` |

### 20.2 Perintah verifikasi

```bash
npm run dev        # Next.js dev server
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run test       # vitest run
npm run check      # typecheck + lint + test + validate:sql
npm run build      # build produksi
```

### 20.3 Akun seed

Semua password `Klinik123!`:

`owner@klinik.test`, `admin@klinik.test`, `dokter@klinik.test`,
`resepsi@klinik.test`, `paramedis@klinik.test`, `klien@klinik.test`.

### 20.4 Batasan lingkungan saat ini

- Konfirmasi email Supabase aktif + SMTP bawaan → signup live bisa kena rate limit.
- GoTrue menolak domain `.test` untuk signup baru; seed lama tidak terpengaruh.
- Tidak ada route handler `src/app/api/`; webhook pembayaran dan worker outbox belum
  ada. Belum ada E2E Playwright; verifikasi alur masih manual + unit test domain.
- Tidak ada Docker/Postgres lokal; migrasi divalidasi parser lalu diterapkan lewat
  MCP.
- `apply_migration` MCP memakai timestamp per detik; beri jeda antar panggilan.
- `/admin/<section>` tak dikenal memanggil `notFound()`; UI 404 bisa terkirim dengan
  status HTTP 200 karena streaming (tercatat di `PROGRESS.md`).
- Halaman admin, booking, masuk, dan portal memakai `export const instant = false`
  karena sesi per request. Halaman yang membaca sesi/`Date.now()` memanggil
  `connection()` (admin layout, halaman admin, booking, masuk).

---

## Ringkasan satu halaman

```text
Pengunjung → /booking → pilih slot → isi data → booking pending + nomor BK
     ↓
Resepsionis → /admin/jadwal → konfirmasi → owners/pets dicocokkan/dibuat
     ↓                                  → visits confirmed (source public)
     ↓
Pasien datang → /admin/antrean → check-in → nomor antrean
     ↓
Dokter/paramedis → triase (vital + prioritas) → panggil/periksa
     ↓
in_exam → treatment → awaiting_payment → paid → completed
     ↓
(Selanjutnya, belum dibangun: SOAP, resep + approval dosis, stok FIFO,
 invoice, pembayaran, struk, outbox WA, portal riwayat/tagihan)
```

Alur yang **sudah utuh** berhenti di antrean + transisi status. Alur klinis dan
keuangan berikutnya sudah punya skema, RLS, trigger, dan domain murni, tetapi belum
punya UI/worker. Dokumen ini sengaja membedakan keduanya agar tidak ada asumsi bahwa
fitur yang belum dibangun sudah berjalan.
