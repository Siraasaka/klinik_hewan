# Rencana Revisi Dashboard Klinik Hewan

Status: rencana, belum dieksekusi.
Tanggal: 17 Desember 2026.

Dokumen ini adalah satu-satunya acuan untuk revisi dashboard, booking, lampiran, keranjang, stok, dan layanan. Setiap sesi mengerjakan satu bagian saja, lalu hasilnya digabung sesuai urutan di bagian **Urutan merge**.

---

## Tujuan

1. Dashboard kalender tetap di satu URL `/admin`, tidak ganti link saat pindah tanggal/minggu, dan scroll tidak reset.
2. Booking baru bisa dibuat dari kalender dengan memilih tanggal, jam, lalu dokter.
3. Booking yang sudah ada bisa diklik untuk melihat detail, ubah jadwal, atau batalkan.
4. Lampiran dibuka sebagai preview, bukan langsung diunduh.
5. Keranjang memakai satu nama item, punya tombol invoice yang terlihat, dan memberi warning stok obat.
6. Layanan bisa dihapus jika belum dipakai.

---

## Keputusan yang sudah disepakati

### Kalender

- URL dashboard selalu `/admin`.
- Tanggal dan minggu disimpan sebagai state di halaman, bukan query `?tgl=`.
- Refresh halaman kembali ke minggu berjalan.
- Pindah tanggal/minggu tidak memicu navigasi halaman dan tidak mengubah posisi scroll.
- Data minggu baru diambil lewat server action `loadAgendaWeekAction(monday)`.

### Tambah booking

- Tidak ada tombol `+`.
- Desktop: klik area kosong di kolom tanggal membuka side sheet booking.
- Mobile: klik area kosong di bawah daftar pasien, atau baris teks `Tambah booking`, membuka side sheet.
- Kartu booking yang sudah ada tetap bisa diklik dan membuka detail, bukan langsung pindah halaman.
- Form booking memakai side sheet yang sudah ada, bukan modal tengah.
- Urutan form: **tanggal -> jam -> dokter -> pasien -> layanan -> keluhan**.
- Jam dipilih dulu. Setelah jam dipilih, daftar dokter menyesuaikan.
- Dokter yang tidak bisa dipilih tetap tampil abu-abu dengan catatan:
  - `Cuti`
  - `Ada jadwal lain`
  - `Tidak praktik di jam ini`
  - `Di luar jam praktik`
- Slot yang masih punya minimal satu dokter kosong bisa dipilih.
- Booking langsung berstatus `confirmed`.
- Validasi slot dilakukan ulang di server saat menyimpan.

### Pasien dan klien

- Picker pasien mencari berdasarkan:
  - nama hewan,
  - nomor HP pemilik,
  - nama pemilik,
  - email pemilik.
- Bisa menambah hewan baru.
- Jika hewan baru:
  - pilih klien terdaftar lewat pencarian nama/HP/email, atau
  - buat klien baru seperti form walk-in.
- Picker klien terdaftar memakai pola pencarian seperti picker hewan di walk-in, bukan dropdown biasa.

### Booking yang sudah ada

- Klik kartu booking membuka side sheet detail.
- Isi detail: hewan, pemilik, layanan, dokter, tanggal, jam, status.
- Aksi:
  - `Buka kunjungan`,
  - `Ubah jadwal` untuk status booking/terkonfirmasi,
  - `Batalkan booking` dengan konfirmasi untuk status booking/terkonfirmasi,
  - `X` untuk menutup.

### Role

| Aksi | Admin | Resepsionis | Dokter | Paramedis | Klien |
|---|---|---|---|---|---|
| Tambah booking dari kalender | Ya | Ya | Ya | Ya | Tidak |
| Lihat detail booking | Ya | Ya | Ya | Ya | Tidak |
| Ubah jadwal / batalkan booking | Ya | Ya | Ya | Ya | Tidak |
| Buat invoice dari keranjang | Ya | Ya | Ya | Ya | Tidak |
| Lihat invoice | Ya | Ya | Ya | Ya | Tidak |
| Terima pembayaran / batalkan invoice | Ya | Ya | Tidak | Tidak | Tidak |
| Ubah isi keranjang | Ya | Tidak | Ya | Ya | Tidak |
| Hapus layanan | Ya | Tidak | Tidak | Tidak | Tidak |
| Ubah tarif / aktif-nonaktif layanan | Ya | Tidak | Tidak | Tidak | Tidak |
| Hapus rekam medis | Tidak | Tidak | Tidak | Tidak | Tidak |

Catatan:

- `Buat invoice` dibuka untuk semua staf. Yang tetap terbatas hanya pembayaran dan pembatalan invoice.
- Resepsionis bisa membuat invoice, tetapi belum bisa menambah item keranjang. Ini aturan lama dan tidak diubah dalam revisi ini.
- Rekam medis tetap append-only.

---

## Aturan kerja untuk setiap sesi

- Baca `AGENTS.md` dan dokumen ini sebelum mulai.
- Kerjakan hanya bagian sesi yang ditugaskan. Jangan menyentuh file di luar daftar kepemilikan sesi.
- Jangan menambah komentar kode. Pengecualian hanya direktif tool.
- TypeScript strict, jangan memakai `any`.
- Setiap aksi sensitif menulis `audit_logs`.
- Uang tetap integer rupiah.
- Stok hanya berubah lewat ledger; jangan update stok langsung.
- Jalankan `npm run check` sebelum selesai.
- Jangan mengubah `PROGRESS.md` kecuali sesi QA akhir.
- Jika menemukan kebutuhan di luar rencana, catat di akhir laporan sesi, jangan langsung dikerjakan.
- Satu sesi sebaiknya memakai worktree/branch sendiri agar tidak saling menimpa.

Contoh worktree:

```powershell
git worktree add "../klinik-hewan-s1" -b feat/s1-kalender
git worktree add "../klinik-hewan-s2" -b feat/s2-booking-core
git worktree add "../klinik-hewan-s4" -b feat/s4-lampiran
git worktree add "../klinik-hewan-s5" -b feat/s5-keranjang
git worktree add "../klinik-hewan-s6" -b feat/s6-layanan
```

S3 dan QA dikerjakan setelah branch terkait digabung.

---

## Pembagian sesi

| Sesi | Nama | Paralel dengan | Depends on | File utama |
|---|---|---|---|---|
| S1 | Kalender satu URL | S2, S4, S5, S6 | - | `agenda-week.tsx`, `admin/page.tsx`, `agenda-actions.ts` |
| S2 | Booking core | S1, S4, S5, S6 | - | `booking-sheet.tsx`, `visit-detail-sheet.tsx`, `antrean/forms.tsx`, `antrean/actions.ts`, `patients.ts`, migrasi |
| S3 | Integrasi booking ke kalender | - | S1 + S2 | `agenda-week.tsx`, `admin/page.tsx` |
| S4 | Preview lampiran | S1, S2, S5, S6 | - | `medis/actions.ts`, `medis/attachments.tsx` |
| S5 | Keranjang dan invoice | S1, S2, S4, S6 | - | `cart.ts`, `visit-cart.tsx`, `cart-actions.ts`, `pemeriksaan/page.tsx`, `kasir/actions.ts`, `kunjungan.tsx` |
| S6 | Hapus layanan | S1, S2, S4, S5 | - | `services.ts`, `pengaturan/actions.ts`, `layanan-tab.tsx` |
| QA | Gabung, uji, PROGRESS | - | Semua | `PROGRESS.md` |

Gelombang kerja:

1. **Gelombang 1 (paralel):** S1, S2, S4, S5, S6.
2. **Gelombang 2:** S3 setelah S1 dan S2 selesai.
3. **Gelombang 3:** QA setelah semua selesai.

Jika slot sesi terbatas, prioritas cepat: S5, S6, S4. Booking kalender (S1 -> S2 -> S3) adalah pekerjaan terbesar.

---

## S1 - Kalender satu URL

### Tujuan

Menghilangkan navigasi `?tgl=` dan menjaga scroll saat pindah tanggal/minggu.

### File yang boleh diubah

- `src/app/admin/page.tsx`
- `src/components/agenda-week.tsx`
- `src/app/admin/agenda-actions.ts` (baru)

### Langkah

1. Ubah `src/app/admin/page.tsx`:
   - hapus ketergantungan pada `searchParams.tgl`,
   - `selected = todayWib()`,
   - `monday = weekStart(selected)`,
   - tetap memuat agenda minggu berjalan.
2. Buat `src/app/admin/agenda-actions.ts`:
   - `"use server"`,
   - `loadAgendaWeekAction(monday: string): Promise<AgendaRow[]>`,
   - guard staf,
   - validasi `monday` adalah tanggal valid,
   - panggil `listAgenda(monday, addDays(monday, 6))`.
3. Ubah `src/components/agenda-week.tsx` menjadi client component:
   - state `monday`, `selected`, `rows`, `loading`, `error`,
   - tombol minggu lalu/berikutnya memanggil action,
   - pilih tanggal/hari hanya mengubah `selected`,
   - tombol `Hari ini` mengubah state ke hari ini,
   - jangan menghasilkan link `/admin?tgl=...`,
   - URL tidak berubah saat pindah tanggal/minggu.
4. Pertahankan tampilan yang ada. Jangan menambahkan UI booking di sesi ini.

### Acceptance

- Pindah tanggal di mobile tidak mengubah URL dan tidak reset scroll.
- Pindah minggu tidak mengubah URL.
- Refresh kembali ke minggu berjalan.
- `npm run check` hijau.

### Catatan konflik

S3 akan mengedit `agenda-week.tsx` dan `admin/page.tsx` lagi. S1 harus selesai dan digabung sebelum S3.

---

## S2 - Booking core

### Tujuan

Membuat side sheet booking, memperluas form walk-in, memperbaiki pencarian pasien/klien, dan menyiapkan action booking. Sesi ini belum mengubah kalender.

### File yang boleh diubah

- `src/app/admin/booking-sheet.tsx` (baru)
- `src/app/admin/visit-detail-sheet.tsx` (baru)
- `src/app/admin/antrean/forms.tsx`
- `src/app/admin/antrean/actions.ts`
- `src/lib/db/patients.ts`
- `supabase/migrations/*_patient_directory_email.sql` (baru)
- `src/lib/domain/scheduling.ts` hanya jika butuh helper murni baru; utamakan helper yang sudah ada.

### Langkah

1. **Email direktori pasien**
   - Buat migrasi append-only untuk `create or replace view public.v_patient_directory` dengan tambahan `client_email` dari `clients.email`.
   - Pertahankan kolom lama dan urutan yang dibutuhkan.
   - Pastikan grant select untuk `authenticated` tetap ada.
   - Tambah `client_email` ke `OwnerPetOption`.
   - `listOwnerPetOptions()` mengambil `client_email`.

2. **Picker pasien dan klien**
   - Perluas `PetPicker` agar mencari nama hewan, nama pemilik, HP, dan email.
   - Tampilkan email di hasil pencarian.
   - Tambah `ClientPicker` dengan pola Popover yang sama:
     - input pencarian nama/HP/email,
     - daftar klien unik,
     - pilihan mengisi hidden `owner_id`.
   - Ganti `<select>` klien terdaftar di bagian tambah hewan baru dengan `ClientPicker`.
   - Alur klien baru tetap seperti walk-in.

3. **Form booking**
   - Tambah prop opsional ke `WalkInForm`:
     ```ts
     mode?: "walk_in" | "booking";
     booking?: {
       owners: OwnerPetOption[];
       doctors: DoctorOption[];
       services: VisitServiceOption[];
       rules: ScheduleRule[];
       timeOff: TimeOff[];
       occupied: OccupiedSlot[];
       minDate: string;
       maxDate: string;
       defaultDate?: string;
       editVisit?: {
         id: string;
         petId: string;
         serviceId: string | null;
         doctorId: string | null;
         scheduledAt: string;
         chiefComplaint: string | null;
       };
     };
     ```
   - Mode `walk_in` tidak berubah perilakunya.
   - Mode `booking`:
     - tanggal,
     - pilihan jam,
     - pilihan dokter setelah jam dipilih,
     - pasien/klien,
     - layanan,
     - keluhan.
   - Sembunyikan prioritas di mode booking.
   - Tombol submit: `Simpan booking`.

4. **Logika jam dan dokter**
   - Hitung slot dengan `generateSlots` dan `blockPastSlots` dari `src/lib/domain/scheduling.ts`.
   - Daftar jam = gabungan jam mulai dari semua dokter untuk tanggal itu.
   - Jam tanpa dokter kosong dinonaktifkan.
   - Setelah jam dipilih, tampilkan semua dokter aktif:
     - kosong: bisa dipilih,
     - cuti: disabled + `Cuti`,
     - ada kunjungan lain: disabled + `Ada jadwal lain`,
     - tidak ada jadwal praktik: disabled + `Tidak praktik di jam ini`,
     - di luar jam praktik: disabled + `Di luar jam praktik`.
   - Dokter terpilih disimpan sebagai hidden `doctor_id`.
   - Slot terpilih disimpan sebagai hidden `slot_start` dan `slot_end`.

5. **Side sheet**
   - `BookingSheet` memakai `Sheet`/`SheetContent` yang sudah ada, tanpa trigger tombol.
   - Judul `Booking baru`.
   - Untuk edit, judul `Ubah jadwal`.
   - `BookingSheet` menerima tanggal default dan callback `onSaved` yang nanti dipakai S3 untuk reload minggu.
   - Jangan memakai modal tengah dan jangan menambah komponen dialog baru.

6. **Detail booking**
   - `VisitDetailSheet` menerima `AgendaRow` dan opsi aksi.
   - Tampilkan detail hewan, pemilik, layanan, dokter, waktu, status.
   - `Buka kunjungan` memakai link yang sudah ada.
   - `Ubah jadwal` membuka `BookingSheet` mode edit.
   - `Batalkan booking` memakai konfirmasi dan action baru.
   - Hanya tampilkan ubah/batal untuk status booking/terkonfirmasi.

7. **Action**
   - Ekstrak resolusi klien/hewan dari `checkInAction` menjadi helper lokal `resolveIntakePet` yang dipakai `checkInAction` dan action booking.
   - `createStaffBookingAction`:
     - guard semua staf,
     - validasi layanan,
     - validasi tanggal maksimal 60 hari,
     - muat ulang jadwal, cuti, slot terisi,
     - `generateSlots` + `assertSlotAvailable`,
     - simpan `visits` dengan `status: "confirmed"`, `source: "internal"`, `scheduled_at`, `scheduled_end_at`, queue null,
     - audit `visit.booking_create`,
     - tangkap unique violation slot dengan pesan `Slot baru saja diambil. Pilih jam lain.`,
     - `revalidatePath("/admin")`.
   - `updateBookingScheduleAction`:
     - guard semua staf,
     - hanya untuk status `booked`/`confirmed`,
     - validasi slot yang sama,
     - update jadwal + dokter,
     - audit `visit.reschedule`,
     - revalidate `/admin`.
   - `cancelBookingAction`:
     - guard semua staf,
     - hanya untuk status `booked`/`confirmed`,
     - gunakan `assertTransition`/jalur pembatalan yang sudah ada,
     - isi alasan pembatalan,
     - audit `visit.cancel_booking`,
     - revalidate `/admin`.

8. **Uji yang disarankan**
   - Tambah unit test untuk aturan inti jika ada helper murni baru: dokter A terisi, dokter B tetap tersedia di jam yang sama.
   - Jika tidak ada helper baru, pastikan test `scheduling` yang ada tetap hijau.

### Acceptance

- Side sheet booking bisa dirender dengan props data.
- Mode walk-in di halaman antrean tetap berjalan.
- Pencarian email dan `ClientPicker` bekerja.
- Action booking memvalidasi slot di server.
- `npm run check` hijau.
- Belum ada import ke `agenda-week.tsx`; integrasi dilakukan S3.

---

## S3 - Integrasi booking ke kalender

### Tujuan

Menghubungkan `BookingSheet`, `VisitDetailSheet`, dan data booking ke kalender S1. Sesi ini baru boleh mulai setelah S1 dan S2 digabung.

### File yang boleh diubah

- `src/components/agenda-week.tsx`
- `src/app/admin/page.tsx`

### Langkah

1. `src/app/admin/page.tsx` memuat data untuk booking:
   - `listOwnerPetOptions()`,
   - `listDoctors()`,
   - `listActiveVisitServices()`,
   - `listPublicSchedule()`,
   - `listPublicTimeOff()`,
   - `listPublicBookedSlotsRange(today, addDays(today, BOOKING_WINDOW_DAYS))`.
2. Map data ke bentuk yang dipakai `WalkInForm`:
   - `rules` dengan `active: true`,
   - `timeOff`,
   - `occupied` dari `scheduled_at`/`scheduled_end_at`.
3. Kirim `bookingOptions` dan `canBook` ke `AgendaWeek`. `canBook` true untuk semua staf.
4. Di `AgendaWeek`:
   - tambah state `bookingDate`, `editVisit`, `detailRow`,
   - render satu `BookingSheet` dan satu `VisitDetailSheet`,
   - klik area kosong kolom tanggal membuka booking,
   - klik kartu booking membuka detail,
   - mobile: klik area kosong di bawah daftar atau baris teks `Tambah booking`,
   - setelah booking/ubah/batal sukses, panggil `loadAgendaWeekAction(monday)` untuk memperbarui baris tanpa pindah halaman.
5. Implementasi klik area kosong:
   - kolom tanggal `relative`,
   - tombol transparan `absolute inset-0` di belakang kartu dengan `aria-label`,
   - kartu dan header `relative z-10`,
   - jangan memakai tombol `+`.
6. Pastikan klik kartu tidak memicu form booking.

### Acceptance

- Klik area kosong kolom membuka side sheet booking untuk tanggal itu.
- Klik kartu membuka detail.
- Booking baru langsung muncul di agenda minggu berjalan.
- Ubah/batal memperbarui agenda.
- URL tetap `/admin`.
- `npm run check` hijau.

---

## S4 - Preview lampiran

### File yang boleh diubah

- `src/app/admin/medis/actions.ts`
- `src/app/admin/medis/attachments.tsx`

### Langkah

1. Ganti `downloadAttachmentAction` yang redirect menjadi `attachmentLinksAction(id)`:
   - guard `admin`, `vet`, `paramedic`,
   - hormati aturan lampiran arsip,
   - kembalikan `viewUrl` dan `downloadUrl`,
   - signed URL 300 detik,
   - `downloadUrl` memakai `createSignedUrl(path, 300, { download: file_name })`.
2. Di `attachments.tsx`:
   - tombol `Buka` menjadi `Lihat`,
   - klik mengambil tautan lalu membuka `Sheet`,
   - gambar memakai `<img>`,
   - PDF memakai `<iframe>`,
   - tombol `Unduh`,
   - tombol `Tutup` dan `X` bawaan Sheet,
   - tampilkan error jika tautan gagal.
3. Hapus `DownloadForm` lama.

### Acceptance

- Klik lampiran tidak langsung mengunduh.
- Preview tampil.
- `Unduh` mengunduh file.
- `X`/`Tutup` menutup.
- `npm run check` hijau.

---

## S5 - Keranjang dan invoice

### File yang boleh diubah

- `src/lib/db/cart.ts`
- `src/app/admin/pemeriksaan/[visitId]/visit-cart.tsx`
- `src/app/admin/pemeriksaan/[visitId]/cart-actions.ts`
- `src/app/admin/pemeriksaan/[visitId]/page.tsx`
- `src/app/admin/pemeriksaan/[visitId]/kunjungan.tsx`
- `src/app/admin/kasir/actions.ts`

### Langkah

1. **Satu nama item**
   - Hapus select `Dari katalog` dan input `Nama tampilan invoice`.
   - Satu input `Nama item (tampil di invoice)` memakai `<datalist>`.
   - Pilih katalog -> isi `ref_type`, `ref_id`, harga.
   - Ketik manual -> `ref_type = manual`.
   - Hapus state `label`.
   - Daftar item menampilkan satu nama: `label ?? description`.
2. **Stok obat**
   - Tambah `stock: number | null` ke `CartCatalogItem`.
   - `listCartCatalog()` ikut query `v_drug_stock` (`id, stock`).
   - Tampilkan status stok di datalist dan warning setelah memilih obat.
   - Disable submit jika stok kurang.
   - Item obat yang sudah ada di keranjang juga menampilkan warning stok.
   - `addCartItemAction` menolak obat dengan stok kurang dari quantity.
3. **Tombol invoice**
   - `pemeriksaan/page.tsx` kirim `invoiceId` dan `canInvoice` (semua staf).
   - `VisitCart` menampilkan:
     - `Lihat invoice` -> `/admin/kasir/{invoiceId}` jika ada,
     - form `Buat invoice` memakai `createInvoiceAction` jika belum ada.
   - Error action ditampilkan.
   - Hapus item invoice dari dropdown `...` di `kunjungan.tsx`.
4. **Role invoice**
   - Di `kasir/actions.ts`, buat guard khusus `INVOICE_CREATORS = ["admin", "receptionist", "vet", "paramedic"]` untuk `createInvoiceAction`.
   - Jangan ubah guard pembayaran/void yang tetap `CASHIER_ROLES`.

### Acceptance

- Satu field nama item bekerja untuk katalog dan manual.
- Obat stok 0 langsung warning dan tidak bisa ditambah.
- `Buat invoice` terlihat dan berfungsi.
- `Lihat invoice` membuka halaman invoice.
- Dropdown `...` tidak lagi menyembunyikan aksi invoice.
- `npm run check` hijau.

---

## S6 - Hapus layanan

### File yang boleh diubah

- `src/lib/db/services.ts`
- `src/app/admin/pengaturan/actions.ts`
- `src/app/admin/pengaturan/layanan-tab.tsx`

### Langkah

1. `deleteService(id)` di `services.ts`.
2. `deleteServiceAction` di `pengaturan/actions.ts`:
   - guard admin,
   - ambil layanan sebelum hapus untuk audit,
   - jika FK `23503`, kembalikan pesan agar layanan dinonaktifkan,
   - audit `service.delete`,
   - revalidate path.
3. Tombol hapus di `RowActions` dengan konfirmasi, memakai `ConfirmSubmit` atau form action state.
4. Tampilkan pesan gagal di baris layanan.

### Acceptance

- Layanan belum dipakai bisa dihapus.
- Layanan sudah dipakai gagal dengan pesan jelas.
- Nonaktifkan tetap bekerja.
- `npm run check` hijau.

---

## QA - Gabung, uji, dan PROGRESS

Dilakukan setelah semua branch digabung.

### Langkah

1. Gabungkan branch dengan urutan:
   - S1
   - S2
   - S3
   - S4
   - S5
   - S6
2. Jalankan:
   ```bash
   npm run check
   npm run build
   ```
3. Terapkan migrasi email direktori ke Supabase via MCP `apply_migration`.
   - Beri jeda sekitar 1,3 detik jika ada migrasi lain.
4. Uji manual:
   - dashboard mobile: pindah tanggal/minggu, URL tetap `/admin`, scroll tidak reset,
   - klik area kosong kolom -> booking,
   - pilih jam -> dokter menyesuaikan, dokter cuti/terisi abu-abu dengan catatan,
   - cari pasien dengan HP/nama/email,
   - tambah hewan baru ke klien terdaftar lewat pencarian,
   - buat klien baru,
   - booking bentrok ditolak,
   - klik booking -> detail -> ubah/batal,
   - lampiran -> preview -> unduh/tutup,
   - keranjang -> satu nama item -> warning stok -> buat invoice -> lihat invoice,
   - hapus layanan belum dipakai dan sudah dipakai.
5. Update `PROGRESS.md`:
   - milestone,
   - migrasi terpasang,
   - file kunci,
   - catatan risiko.
6. Tampilkan prompt lanjutan untuk sesi berikutnya.

---

## Prompt per sesi

Tempel prompt berikut ke sesi baru. Ganti nama branch/worktree sesuai kebutuhan.

### Prompt S1

```text
Baca C:\Users\Ikhwan\Downloads\Klinik Hewan\AGENTS.md dan docs\PLAN-REVISI-2026-12.md.
Kerjakan hanya sesi S1 (Kalender satu URL). Jangan mengerjakan S2-S6.
File yang boleh diubah: src/app/admin/page.tsx, src/components/agenda-week.tsx, src/app/admin/agenda-actions.ts.
Tujuan: dashboard tetap di /admin, pindah tanggal/minggu memakai state, data minggu baru lewat server action, scroll tidak reset.
Jangan menambahkan UI booking. Jangan mengubah file lain. Jangan menulis komentar kode.
Jalankan npm run check. Laporkan file yang berubah, hasil check, dan risiko.
```

### Prompt S2

```text
Baca C:\Users\Ikhwan\Downloads\Klinik Hewan\AGENTS.md dan docs\PLAN-REVISI-2026-12.md.
Kerjakan hanya sesi S2 (Booking core). Jangan mengerjakan S1, S3-S6.
File yang boleh diubah: src/app/admin/booking-sheet.tsx (baru), src/app/admin/visit-detail-sheet.tsx (baru), src/app/admin/antrean/forms.tsx, src/app/admin/antrean/actions.ts, src/lib/db/patients.ts, migrasi email v_patient_directory.
Buat side sheet booking, pencarian pasien/klien dengan email, alur tambah hewan baru, pemilihan jam lalu dokter, action create/update/cancel booking, dan detail booking.
Jangan mengimpor komponen baru ke agenda-week.tsx; integrasi dilakukan S3.
Jalankan npm run check. Jangan update PROGRESS.md.
```

### Prompt S3

```text
Baca C:\Users\Ikhwan\Downloads\Klinik Hewan\AGENTS.md dan docs\PLAN-REVISI-2026-12.md.
Kerjakan hanya sesi S3 (Integrasi booking ke kalender). Pastikan branch S1 dan S2 sudah digabung.
File yang boleh diubah: src/components/agenda-week.tsx dan src/app/admin/page.tsx.
Hubungkan BookingSheet dan VisitDetailSheet ke kalender: klik area kosong kolom membuka booking, klik kartu membuka detail, reload minggu setelah simpan/ubah/batal. Jangan memakai tombol +.
Jalankan npm run check. Uji alur booking manual.
```

### Prompt S4

```text
Baca C:\Users\Ikhwan\Downloads\Klinik Hewan\AGENTS.md dan docs\PLAN-REVISI-2026-12.md.
Kerjakan hanya sesi S4 (Preview lampiran).
File yang boleh diubah: src/app/admin/medis/actions.ts dan src/app/admin/medis/attachments.tsx.
Ganti redirect unduh dengan preview Sheet, sediakan tombol Unduh dan Tutup/X. Jangan mengubah file lain.
Jalankan npm run check. Jangan update PROGRESS.md.
```

### Prompt S5

```text
Baca C:\Users\Ikhwan\Downloads\Klinik Hewan\AGENTS.md dan docs\PLAN-REVISI-2026-12.md.
Kerjakan hanya sesi S5 (Keranjang dan invoice).
File yang boleh diubah: src/lib/db/cart.ts, src/app/admin/pemeriksaan/[visitId]/visit-cart.tsx, src/app/admin/pemeriksaan/[visitId]/cart-actions.ts, src/app/admin/pemeriksaan/[visitId]/page.tsx, src/app/admin/pemeriksaan/[visitId]/kunjungan.tsx, src/app/admin/kasir/actions.ts.
Gabungkan nama item dan nama invoice jadi satu field, tambah warning stok obat, tampilkan tombol Buat invoice/Lihat invoice di tab Keranjang, dan buka create invoice untuk semua staf tanpa mengubah guard pembayaran.
Jalankan npm run check. Jangan update PROGRESS.md.
```

### Prompt S6

```text
Baca C:\Users\Ikhwan\Downloads\Klinik Hewan\AGENTS.md dan docs\PLAN-REVISI-2026-12.md.
Kerjakan hanya sesi S6 (Hapus layanan).
File yang boleh diubah: src/lib/db/services.ts, src/app/admin/pengaturan/actions.ts, src/app/admin/pengaturan/layanan-tab.tsx.
Tambah hapus layanan dengan guard admin, audit, dan penanganan FK 23503. Jangan mengubah file lain.
Jalankan npm run check. Jangan update PROGRESS.md.
```

### Prompt QA

```text
Baca C:\Users\Ikhwan\Downloads\Klinik Hewan\AGENTS.md dan docs\PLAN-REVISI-2026-12.md.
Semua branch S1-S6 sudah digabung. Jalankan npm run check dan npm run build, terapkan migrasi email ke Supabase, uji manual seluruh alur, lalu update PROGRESS.md dan tampilkan prompt lanjutan.
```

---

## Risiko dan catatan

- Data slot bisa basi antara halaman dibuka dan tombol simpan ditekan. Validasi server + unique index tetap menolak benturan.
- Refresh dashboard kembali ke minggu berjalan karena URL tidak menyimpan tanggal.
- Klik area kosong kolom yang penuh kartu mungkin sulit; baris teks `Tambah booking` adalah fallback.
- Preview PDF di iOS/Safari bisa berbeda; sediakan tombol buka di tab baru jika diperlukan.
- Semua staf bisa membuat invoice, tetapi pembayaran tetap terbatas pada admin/resepsionis. Pastikan ini memang yang diinginkan.
- Migrasi view `v_patient_directory` harus diuji dengan `npm run validate:sql` sebelum diterapkan.
- Jangan mengubah guard pembayaran saat membuka create invoice.
