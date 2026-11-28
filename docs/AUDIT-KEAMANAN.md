# Audit Keamanan — OWASP (28 Nov 2026)

Ruang lingkup: aplikasi web Klinik Hewan (Next.js 16.4.6, App Router, Server
Actions), Supabase (Postgres + Auth + RLS) project `qbohhnodbckqmftepkqw`, worker
WhatsApp, dan skrip otomasi harian. Basis kode: branch
`feat/audit-keamanan-owasp` (dari `feat/antrean-panel-aktif` @ `8735eee`).

Metode:

1. Baca kode jalur auth, Server Action, route handler, akses DB, dan provider.
2. `npm audit` (production dan seluruh dependensi).
3. `curl -I` ke dev server untuk header respons nyata.
4. Supabase Security Advisor + query katalog live (`pg_tables`, `pg_proc`,
   `pg_policies`) untuk RLS, GRANT, dan fungsi `SECURITY DEFINER`.
5. Telusur policy RLS per tabel yang menyimpan PII/uang/rekam medis.

Batasan: bukan uji penetrasi beban; dashboard Supabase Auth (SMTP, konfirmasi
email, leaked-password) tidak dapat diubah dari kode sehingga dicatat sebagai
tindakan manual. Tidak ada endpoint webhook di repo, jadi pengujian signature
webhook belum berlaku (lihat R-05).

---

## Ringkasan temuan

| ID | Tingkat | Temuan | Status |
|---|---|---|---|
| K-01 | **Kritis** | Signup klien mandiri menautkan akun ke pemilik lama hanya dari nomor telepon | **Diperbaiki** (0041) |
| T-01 | **Tinggi** | Tidak ada security header/CSP; `X-Powered-By` bocor | **Diperbaiki** |
| T-02 | **Tinggi** | Rate limit booking publik bisa dilewati lewat RPC langsung | **Diperbaiki sebagian** (0040 + Turnstile) |
| S-01 | Sedang | `shadcn` (CLI) ada di `dependencies`; 4 advisory moderat | **Diperbaiki** |
| S-02 | Sedang | Leaked-password protection Supabase belum aktif | Diterima — fitur Pro-only |
| S-03 | Sedang | Login/logout tidak diaudit; tidak ada lockout aplikasi | **Diperbaiki sebagian** (`7b0f283`) |
| S-04 | Sedang | `audit_logs.ip` / `user_agent` tidak pernah diisi | **Diperbaiki** |
| S-05 | Sedang | UI unggah gambar menerima SVG | **Diperbaiki** (permukaan laten) |
| R-01 | Rendah | Dua implementasi `cn` (paket `cn` vs `src/lib/utils.ts`) | **Diperbaiki** |
| R-02 | Rendah | Pesan error mentah Supabase diteruskan ke UI | **Diperbaiki** (`7b0f283`) |
| R-03 | Rendah | `pg_trgm` di schema `public` | Diterima (index bergantung) |
| R-04 | Rendah | 5 view `SECURITY DEFINER` | Diterima sadar |
| R-05 | Rendah | Belum ada endpoint webhook; belum ada verifikasi signature | Catatan untuk M3 |
| R-06 | Rendah | `booking_rate_limit_buckets` RLS tanpa policy | Diterima (deny-all) |

Commit perbaikan (branch `feat/audit-keamanan-owasp`):

| Commit | Isi |
|---|---|
| `7760f37` | T-01 security header + CSP Report-Only + `poweredByHeader: false` |
| `7f6ee95` | S-01 + R-01 shadcn ke devDependencies, satu helper `cn` |
| `70d0937` | S-04 `ip` + `user_agent` di audit log |
| `d881149` | S-05 tolak SVG pada unggahan gambar |
| `4e23ccb` | T-02 kunci limiter nomor dihitung di database |
| `d68e85a` | K-01 hentikan penautan otomatis + aksi staf `link_owner_portal` |
| `3f3d7d5` | S-04 lanjutan: tolak `ip` yang bukan alamat IP (kolom `inet`) |
| `7b0f283` | S-03 audit login/logout (sebagian) + R-02 pesan error aman |

Tidak ada temuan **Kritis** pada sisi otorisasi data: seluruh 38 tabel `public`
memiliki RLS aktif dan tidak ditemukan jalur IDOR lintas pemilik yang berhasil
setelah K-01 ditutup.

---

## K-01 — Signup klien menautkan akun ke pemilik lama hanya dari nomor telepon

**Tingkat: Kritis** · OWASP A01 (Broken Access Control) / A07 (Identification
and Authentication Failures)

**Bukti**

`supabase/migrations/0014_client_signup.sql:40-72`:

```sql
insert into public.owners (full_name, phone, email)
values (..., v_phone, new.email)
on conflict (phone) do nothing;

select o.id, o.email into v_owner, v_owner_email
  from public.owners o where o.phone = v_phone;

select exists (select 1 from public.owner_users ou where ou.owner_id = v_owner)
  into v_linked;

-- Jangan klaim data lama yang sudah tertaut atau sudah punya email lain.
if v_linked then return new; end if;
if v_owner_email is not null
   and lower(v_owner_email) <> lower(coalesce(new.email, '')) then
  return new;
end if;

insert into public.owner_users (user_id, owner_id) values (new.id, v_owner);
```

Pemilik yang didaftarkan staf lewat `/admin/pasien` sering tidak punya email
(kolom `owners.email` nullable, `0002_people.sql:27`; form pemilik boleh kosong).
Untuk baris seperti itu, `v_owner_email is null` → cabang penolakan dilewati →
`owner_users` langsung dibuat dari data yang **diketik pendaftar sendiri**
(`phone`, `full_name`, `email` divalidasi hanya formatnya di
`src/app/masuk/actions.ts:29-47`, `:76-86`).

Data live saat audit: 2 pemilik, 1 belum tertaut, 0 di antaranya beremail NULL —
tetapi tidak ada yang mencegah staf membuat pemilik tanpa email besok.

**Dampak**

Penyerang yang mengetahui nomor WhatsApp seorang klien dapat mendaftar dengan
nomor tersebut (email miliknya sendiri, atau email klien bila konfirmasi email
mati) dan langsung memperoleh `owner_users` milik korban. RLS memakai
`app.owns_pet()` (`0008_rls.sql:56-70`) dan `app.current_owner_id()`
(`0008_rls.sql:44-54`), sehingga penyerang dapat membaca hewan, riwayat
kunjungan, vaksinasi, dan tagihan korban dari portal. Melanggar UU PDP.

Catatan: pencocokan email juga tidak cukup sebagai bukti kepemilikan bila
**Confirm email** dimatikan — pendaftar dapat mengetik email korban tanpa bisa
membacanya. Karena itu perbaikan tidak boleh bersandar pada email saja.

**Perbaikan (dipilih: opsi 1 + 2, migrasi `0041_client_portal_link.sql`)**

1. **Penautan otomatis ke pemilik lama dihentikan.** Trigger hanya menautkan
   `owners` yang dibuat oleh signup itu sendiri:
   `insert ... on conflict (phone) do nothing returning id`. Bila nomor sudah
   terdaftar, `v_owner` null → tidak ada `owner_users`; audit `client.signup`
   mencatat `linked=false, reason=owner_exists_requires_staff_link`.
2. **Aksi staf "Tautkan akun portal"** di `/admin/pasien/pemilik/[id]`
   (hanya owner/admin). Server Action `linkOwnerPortalAction` memvalidasi email
   dan memanggil RPC `public.link_owner_portal(p_owner_id, p_email)`
   (`SECURITY DEFINER`) yang: memeriksa peran aktif pemanggil, mencari
   `auth.users` dari email, menolak akun staf, menolak pemilik/akun yang sudah
   tertaut, menolak pemilik diarsipkan, lalu menulis `owner_users` dan mengisi
   `owners.email` bila kosong. Audit `owner.link_portal` ditulis dari aplikasi.
   Aplikasi tidak memerlukan service role key.
3. Akun yang sudah tertaut sebelum migrasi tidak diubah otomatis. Data live saat
   audit: 1 akun klien seed (`klien@klinik.test`) tertaut ke Budi Santoso —
   terverifikasi sebagai data seed, bukan hasil eksploitasi.

**Verifikasi live (transaksi + rollback, 28 Nov 2026):**

| Kasus | Hasil |
|---|---|
| Signup nomor baru | 1 `owners` + 1 `owner_users`, audit `linked: true` |
| Signup nomor milik pemilik lama | 0 `owner_users` baru, audit `linked: false, reason: owner_exists_requires_staff_link` |
| Admin menautkan akun | 1 baris `owner_users`, `owners.email` terisi |
| Tautkan ulang | ditolak `23505` "Pemilik ini sudah tertaut ke akun portal" |
| Email belum terdaftar | ditolak `P0002` |
| Email akun staf | ditolak `22023` |
| Klien memanggil RPC | ditolak `42501` |
| `anon` execute | `false`; `authenticated` `true` |

Tidak ada baris uji tersisa setelah rollback (0 user/owner uji, pemilik lama
tetap 0 tautan).

---

## T-01 — Tidak ada security header maupun CSP

**Tingkat: Tinggi** · OWASP A05 (Security Misconfiguration)

**Bukti**

`next.config.ts:3-15` hanya mengatur `cacheComponents`, `partialPrefetching`,
dan loader Tailwind — tanpa `headers()` dan tanpa `poweredByHeader: false`.

Respons nyata (dev server, 28 Nov 2026):

```
$ curl -I http://localhost:3200/
HTTP/1.1 200 OK
Cache-Control: no-store
X-Powered-By: Next.js
Content-Type: text/html; charset=utf-8
```

Tidak ada `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`,
`Referrer-Policy`, `Strict-Transport-Security`, maupun `Permissions-Policy`.

**Dampak**

- Halaman admin/portal/struk dapat di-embed di iframe pihak ketiga
  (clickjacking) — aksi sensitif memakai Server Action, tetapi klik tertipu tetap
  bisa memicu aksi yang sah.
- Tidak ada pembatasan sumber script/gaya/gambar → XSS yang lolos akan berjalan
  penuh; CSP adalah lapisan kedua setelah sanitasi.
- `X-Powered-By` memberi tahu stack yang dipakai.

**Perbaikan**

Tambahkan `headers()` di `next.config.ts`:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` + `frame-ancestors 'none'`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
- `Strict-Transport-Security: max-age=63072000; includeSubDomains` (produksi)
- `Content-Security-Policy-Report-Only` tahap pertama, lalu enforce
- `poweredByHeader: false`

Draf CSP awal:

```
default-src 'self';
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:;
font-src 'self' data:;
connect-src 'self' https://<project>.supabase.co wss://<project>.supabase.co;
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
object-src 'none'
```

`'unsafe-inline'` untuk script dibutuhkan Next (bootstrap/hydration dan skrip
inline di landing). Setelah laporan Report-Only bersih, CSP dapat diperketat
dengan nonce di `proxy.ts`.

**Status: diterapkan** (`next.config.ts`, commit `7760f37`). Respons nyata setelah
perubahan:

```
$ curl -I http://localhost:3200/
HTTP/1.1 200 OK
Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self'
  'unsafe-inline'; style-src 'self' 'unsafe-inline'; ...
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
```

`X-Powered-By` tidak lagi muncul. HSTS hanya dikirim di produksi agar localhost
http tidak dipin. CSP masih Report-Only sampai laporan pelanggaran bersih.

---

## T-02 — Rate limit booking publik dapat dilewati

**Tingkat: Tinggi** · OWASP A04 (Insecure Design) / A05

**Bukti**

`public.create_booking` adalah RPC `SECURITY DEFINER` yang dapat dipanggil
`anon` langsung lewat PostgREST (`supabase/migrations/0033_booking_rpc.sql:73-84`,
`:180-182`; dikonfirmasi Advisor: *Public Can Execute SECURITY DEFINER Function*).
Kunci limiter dikirim sebagai parameter pemanggil:

```
p_ip_digest text, p_phone_digest text
```

Validasi di `app._check_booking_rate_limit` hanya memeriksa bentuk
`^[a-f0-9]{64}$` (`0033:24-26`). Tidak ada cara membuktikan digest berasal dari
aplikasi. Pemanggil langsung dapat mengirim 64 karakter acak baru di setiap
permintaan sehingga setiap permintaan masuk bucket berbeda — limiter 5/menit/IP
dan 3/menit/nomor tidak pernah tercapai.

Aplikasi sendiri menghitung digest dengan HMAC benar
(`src/app/booking/actions.ts:88-104`, `src/lib/db/booking-rate-limit.ts:7-13`),
tetapi nilai itu hanya berlaku untuk jalur aplikasi.

**Dampak**

Pengunjung anonim dapat membanjiri `booking_requests` (spam jadwal, slot dokter
terkunci oleh booking `pending`, notifikasi WhatsApp ke staf, dan beban DB).
Tidak ada kebocoran data, tetapi mengganggu operasional dan biaya.

**Perbaikan (0040)**

1. Kunci **nomor** dihitung di dalam SQL dari `p_phone` (dinormalisasi), bukan
   dari parameter pemanggil — sehingga tidak bisa dipalsukan.
2. Kunci IP tetap dari aplikasi (best-effort) karena PostgREST melihat koneksi
   dari server Next, bukan dari browser; menghitung IP di SQL akan membuat semua
   pengunjung berbagi satu bucket.
3. Parameter `p_phone_digest` dihapus dari signature; HMAC nomor di aplikasi
   dibuang. Secret HMAC tetap dipakai untuk digest IP.
4. Risiko sisa dicatat: pemanggil langsung masih dapat memalsukan digest IP dan
   merotasi nomor telepon.

**Mitigasi Tambahan — Turnstile (28 Nov 2026)**

Form `/booking` sekarang memuat widget Turnstile (action `booking`) dan
`createBookingAction` memanggil siteverify sebelum menyimpan: `success`,
`action`, dan `hostname` harus cocok. Token sekali pakai; widget di-reset setelah
kegagalan. Bila widget aktif tetapi `TURNSTILE_SECRET_KEY` belum diisi, server
**menolak** booking (gagal-tertutup) di produksi.

Batasnya: Turnstile hanya menutup jalur form publik. Pemanggil yang memanggil
`public.create_booking` langsung lewat PostgREST tetap bisa melewati limiter.
Penutupan penuh butuh WAF/rate limit di depan PostgREST, atau mencabut `EXECUTE`
untuk `anon` dan memproksikan booking lewat backend. Karena itu status T-02
tetap **diperbaiki sebagian**.

**Verifikasi:** `npm run check` hijau; `validate:sql` 42/42. Uji live 4 booking
berurutan dengan nomor sama: 3 lolos, ke-4 ditolak "Terlalu banyak permintaan
booking" — termasuk saat `p_ip_digest` sengaja dirotasi, sehingga kunci nomor
tidak bisa dilewati. Telepon `123` dan digest pendek ditolak `22023`. Tidak ada
baris uji tersisa setelah rollback.

---

## S-01 — `shadcn` di dependensi produksi + 4 advisory moderat

**Tingkat: Sedang** · OWASP A06 (Vulnerable and Outdated Components)

**Bukti** `npm audit` (28 Nov 2026): `moderate: 4, high: 0, critical: 0`, semuanya
berasal dari `shadcn@4.23.0 → ts-morph → @ts-morph/common → minimatch`
(dua advisory `minimatch` DoS). `shadcn` tidak diimpor kode aplikasi (hanya CLI
generator komponen) tetapi berada di `dependencies` (`package.json:32`), ikut
terpasang di server produksi dan dihitung sebagai permukaan serangan.

**Perbaikan:** pindahkan `shadcn` ke `devDependencies`; `npm audit --omit=dev`
harus bersih dari advisory ini; build tetap jalan.

**Status: diterapkan** (commit `7f6ee95`). Bukti: `npm audit --omit=dev` →
`found 0 vulnerabilities` (sebelum: 4 moderat). `npm audit` penuh masih
menampilkan 4 moderat dari `shadcn` yang kini hanya alat pengembangan — tidak
ikut terpasang di runtime produksi.

---

## S-02 — Leaked-password protection belum aktif

**Tingkat: Sedang** · OWASP A07

**Bukti** Security Advisor live: `auth_leaked_password_protection` (WARN) —
"Leaked password protection is currently disabled". Tidak dapat diubah dari kode.

**Perbaikan:** Dashboard → Authentication → Attack Protection → *Prevent use of
leaked passwords*.

**Status: tidak dapat diaktifkan pada paket Free** — dashboard menolak dengan
"Configuring leaked password protection via HaveIBeenPwned.org is available on
Pro Plans and up". Opsi:

1. Upgrade project ke Pro, lalu aktifkan toggle tersebut.
2. Tetap Free: terima risiko dan perkuat kebijakan sandi (minimal 12 karakter
   di **Authentication → Password requirements**), atau tambahkan pemeriksaan
   HIBP k-anonymity di `signUpAction` (SHA-1 prefix 5 karakter, tanpa Pro).
3. Biarkan Advisor menampilkan peringatan ini; dicatat sebagai risiko diterima.

Password bocor baru berbahaya bila dipakai ulang; login staf produksi sebaiknya
memakai sandi unik dari password manager.

---

## S-03 — Login/logout tidak diaudit dan tidak ada lockout aplikasi

**Tingkat: Sedang** · OWASP A09 (Security Logging and Monitoring Failures)

**Bukti** `src/app/masuk/login-form.tsx:190-206` memanggil
`supabase.auth.signInWithPassword` langsung dari browser; tidak ada tulisan
`audit_logs`. `src/app/actions/auth.ts:7-13` `signOut` juga tidak menulis audit.
`audit_logs` hanya diisi aksi staf setelah login (`src/lib/auth/audit.ts`).
Tidak ada pembatasan percobaan login di aplikasi; mengandalkan rate limit GoTrue.

**Dampak** Sulit membedakan login gagal beruntun vs normal saat investigasi;
tidak ada bukti forensik sesi.

**Perbaikan (sebagian, commit `7b0f283`):**

- Login sukses: `resolveLanding()` — Server Action yang sudah dipanggil form
  setelah `signInWithPassword` — menulis `auth.login` dengan `actor_id`,
  `ip`, dan `user_agent`.
- Logout: `signOut()` membaca sesi lalu menulis `auth.logout` **sebelum**
  `supabase.auth.signOut()`, sehingga identitas masih tersedia.
- RLS diverifikasi live: klien dapat meng-insert audit dengan `actor_id`
  miliknya; mencoba `actor_id` lain ditolak `42501`.
- **Sisa:** login gagal belum diaudit dan belum ada lockout aplikasi. Keduanya
  memerlukan pemindahan `signInWithPassword` dari browser ke Server Action;
  ditunda karena mengubah alur login berisiko. Rate limit GoTrue tetap menjadi
  pertahanan brute force saat ini.

---

## S-04 — `audit_logs.ip` dan `user_agent` tidak pernah diisi

**Tingkat: Sedang** · OWASP A09

**Bukti** Kolom ada (`supabase/migrations/0007_automation.sql:88`), halaman audit
menampilkannya (`src/lib/db/audit.ts:32`), tetapi `writeAudit` hanya mengirim
`actor_id, actor_role, action, entity_type, entity_id, before, after`
(`src/lib/auth/audit.ts:20-28`). Akibatnya detail audit menampilkan "—" dan
investigasi kehilangan sumber request.

**Perbaikan:** `writeAudit` membaca `headers()` (`x-real-ip` lalu entri terakhir
`x-forwarded-for`, plus `user-agent`, dipotong 512 karakter) dan menyertakannya
di insert. Dipakai otomatis oleh semua 30+ aksi yang sudah memanggil `writeAudit`.
Nilai IP divalidasi dengan `net.isIP` karena kolom `audit_logs.ip` bertipe `inet`:
header proxy yang rusak akan menggagalkan insert dan menghilangkan audit.

**Status: diterapkan** (commit `70d0937`, lanjutan `3f3d7d5`) + test
`src/lib/auth/audit.test.ts` (prioritas header, nilai kosong, non-IP).

**Verifikasi:** aksi staf apa pun → baris `audit_logs` punya `ip` dan
`user_agent`; halaman `/admin/audit-log` menampilkannya.

---

## S-05 — UI unggah gambar menerima SVG

**Tingkat: Sedang (laten)** · OWASP A08 (Software and Data Integrity Failures)

**Bukti** `src/app/admin/pengaturan/profil-form.tsx:288-301` menerima
`image/svg+xml` dan `image/x-icon`, membuat `URL.createObjectURL(file)` dan
menampilkannya di `<img>`. Saat ini **tidak ada backend unggah**: `save = () => {}`
(`profil-form.tsx:45-46`) dan spec masa depan pun mengizinkan SVG
(`docs/SPEC/pengaturan-dan-manajemen-akun.md:129`). Karena tidak ada penyimpanan,
belum ada jalur eksekusi.

**Dampak bila backend disambungkan tanpa validasi:** SVG dapat memuat script
(bila dibuka sebagai dokumen) dan menjadi vektor stored XSS pada favicon/logo
yang disajikan dari domain aplikasi.

**Perbaikan:** batasi `accept` ke `image/png,image/jpeg,image/webp`, validasi
ukuran dan tipe di klien, dan catat di spec bahwa server **wajib** memeriksa
magic bytes serta menyajikan berkas dengan `Content-Type` aman / `Content-Disposition`.

**Status: diterapkan** (commit `d881149`) di `profil-form.tsx` dan
`docs/SPEC/pengaturan-dan-manajemen-akun.md`.

---

## R-01 — Dua implementasi `cn`

**Tingkat: Rendah** · OWASP A06

**Bukti** `package.json:24` memuat paket `cn@0.5.2`; 14 komponen
`src/components/ui/*.tsx` mengimpor `from "cn"` (badge, avatar, dropdown-menu,
card, button, label, input, separator, select, skeleton, sheet, table, tooltip,
textarea), sementara `src/lib/utils.ts:4-6` sudah menyediakan `cn` berbasis
`clsx + tailwind-merge` dan dipakai komponen lain. Dua jalur merge kelas dapat
menghasilkan urutan utilitas berbeda dan menambah satu dependensi yang tidak
perlu.

**Perbaikan:** ganti seluruh impor ke `@/lib/utils`, hapus `cn` dari
`dependencies`. Verifikasi visual komponen dasar (tombol, kartu, sheet, select).

**Status: diterapkan** (commit `7f6ee95`): 14 file diganti ke `@/lib/utils`,
paket `cn` dihapus dari `package.json` dan lockfile; `npm run check` hijau.

---

## R-02 — Pesan error mentah Supabase diteruskan ke UI

**Tingkat: Rendah** · OWASP A05

**Bukti** `src/app/masuk/actions.ts:96-99` memakai `error.message` sebagai
fallback; `src/app/masuk/login-form.tsx:197-203` menampilkan
`signInError.message` apa adanya. Pesan GoTrue/PostgREST dapat membocorkan detail
internal (nama constraint, kebijakan, dsb.).

**Perbaikan (commit `7b0f283`):** `signInMessage()` memetakan kredensial salah,
email belum dikonfirmasi, dan rate limit ke pesan Indonesia; pesan lain menjadi
"Gagal masuk. Coba lagi atau hubungi admin." dengan detail hanya di `console.error`
server. Fallback `signUpAction` juga tidak lagi meneruskan `error.message` ke UI.

---

## R-03 — `pg_trgm` di schema `public`

**Tingkat: Rendah** · Advisor `extension_in_public`.

**Diterima**: tiga indeks pencarian pasien (`0011_patient_directory.sql`)
bergantung pada extension ini; memindahkannya berarti membuat ulang indeks pada
tabel produksi. Dicatat, bukan blocker.

## R-04 — View `SECURITY DEFINER`

**Tingkat: Rendah** · Advisor `security_definer_view` (5 view).

**Diterima sadar**: `v_public_doctors`, `v_public_schedule`, `v_public_time_off`,
`v_public_booked_slots` adalah kontrak booking anonim yang hanya mengekspos kolom
terpilih; `v_staff_directory` hanya berisi baris bila `app.is_staff()` dan tanpa
telepon/email (`0027_grooming_staff_directory.sql:9-16`). Alternatifnya memberi
`anon` akses tabel dasar yang jauh lebih luas.

## R-05 — Belum ada endpoint webhook

**Tingkat: Rendah (catatan)** · OWASP A08

`src/app/api/` hanya berisi `admin/laporan/pendapatan.pdf/route.ts`; tidak ada
`/api/webhook`. `StaticQrisPaymentProvider.verifyWebhook` sengaja melempar
`UnsupportedOperationError` (`src/lib/providers/payment/qris-static.ts:38-40`).
Tabel `webhook_events` ada dan hanya dapat ditulis `service_role`
(`0025_security_advisor_hardening.sql`). Saat gateway dinamis (Midtrans/Xendit)
ditambahkan, endpoint **wajib** memverifikasi signature, menyimpan `event_id`
unik untuk idempotensi, dan menolak replay.

## R-06 — `booking_rate_limit_buckets` RLS tanpa policy

**Tingkat: Rendah** · Advisor `rls_enabled_no_policy`.

**Diterima**: tabel internal limiter. RLS aktif + tanpa policy = tidak ada akses
`anon`/`authenticated`; hanya RPC `SECURITY DEFINER` yang menyentuhnya. Ana di
`anon` sudah ditolak pada uji M4.3.

---

## Kontrol yang diverifikasi aman

| Kontrol | Bukti |
|---|---|
| Service role tidak bocor ke klien | `SUPABASE_SERVICE_ROLE_KEY` hanya di `.env.example` dan `scripts/*.mjs`; `.env.local` hanya berisi dua `NEXT_PUBLIC_*`; `.env*` di `.gitignore` |
| RLS aktif di semua tabel | Query live `pg_class`: 38/38 tabel `public` `relrowsecurity = true` |
| IDOR invoice portal | `getPortalInvoice` membaca `v_invoice_summary` (`security_invoker`), policy `invoices_read` membatasi `owner_id = app.current_owner_id()` (`0008:322-324`, `0019:480-513`); id non-milik → `notFound` |
| IDOR hewan/vaksin | `pets_read`/`vaccinations_read` memakai `app.owns_pet()` (`0008:140-145`, `:374-376`); E2E portal membuka hewan pemilik lain → 404 |
| IDOR kasir | `/admin/kasir/[id]` memanggil `requireStaff()` lalu RLS; dokter/paramedis mendapat `notFound` karena policy kasir hanya owner/admin/resepsionis (`0008:322-345`) |
| PDF laporan | `src/app/api/admin/laporan/pendapatan.pdf/route.ts:19-20` memeriksa sesi + `canViewRevenueReport` di server, audit ekspor dicatat |
| Server Action | 30+ aksi memakai `guardStaff(roles)` (`src/lib/action.ts:53-83`); tidak ada mutasi lewat GET; Next memeriksa Origin untuk Server Action |
| Open redirect | `landingPath` hanya menerima `next` yang berada di bawah `/admin` atau `/portal` (`src/lib/auth/session.ts:75-83`) |
| `dangerouslySetInnerHTML` | Hanya skrip inline statis di landing (`src/app/page.tsx:159-164`), tanpa data pengguna |
| Webhook/outbox | `webhook_events` service-role-only; claim/complete/fail outbox hanya `service_role` (`0028:166`, `0029`) |
| Confirm booking | `public.confirm_booking` memvalidasi peran aktif `owner/admin/receptionist` dari `auth.uid()` (`0033:204-208`) |
| Integritas uang/stok/rekam medis | Trigger + RPC dari M1.5–M1.7/M4.4 tetap berlaku; tidak ada `UPDATE stock` langsung; nominal `bigint` |

---

## Tindakan manual yang tidak bisa diselesaikan dari kode

1. **Prevent use of leaked passwords** (S-02) hanya tersedia di paket Pro; pada
   Free dicatat sebagai risiko diterima (lihat S-02).
2. Pastikan **Confirm email** aktif untuk produksi, atau pasang SMTP sendiri.
   Setelah 0041, akun klien yang mendaftar dengan nomor milik pemilik lama
   **tidak** otomatis mendapat akses; staf harus menautkan dari halaman pemilik
   setelah memverifikasi identitas.
3. Turnstile `/booking` sudah ada di kode. Isi
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY` di Vercel, dan
   pastikan domain widget mencakup `klinik-hewan-blue.vercel.app` + `localhost`.
   Sisa risiko T-02 (RPC langsung) lihat catatan di atas.
4. Backup/restore drill (sudah tercatat di `docs/GO-LIVE-M4.3.md`).

---

## Perintah verifikasi

```bash
npm run check
npm run validate:sql
npm audit --omit=dev
curl -I http://localhost:3000/
```
