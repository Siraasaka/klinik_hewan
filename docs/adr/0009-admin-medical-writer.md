# ADR 0009 — Admin ikut menulis rekam medis (pengecualian "hanya dokter")

- Status: **Diterima**
- Tanggal: 2026-12-03
- Mengubah: ADR 0006 (matriks RBAC), tetap tunduk pada ADR 0008 (append-only)

## Konteks

Klinik ini single tenant dan sering dijalankan oleh satu orang yang merangkap
pemilik, admin, dan pengelola operasional. Aturan lama "hanya dokter yang boleh
menulis rekam medis dan menyetujui dosis" membuat admin tidak bisa membantu saat
dokter tidak ada, padahal data klinis tetap harus dicatat pada kunjungan yang
sama. Kebutuhan ini dikunci sebagai keputusan **D1=A** di
`docs/RENCANA-PASCA-AUDIT.md`: admin adalah penulis penuh.

Batas yang tidak boleh ikut longgar: menyerahkan obat (dispense) mengubah stok
nyata dan menyentuh keselamatan pasien, jadi tetap hanya dokter/paramedis.

## Keputusan

1. **Admin boleh menulis** `medical_records` (SOAP), `diagnoses`, `treatments`,
   `prescriptions`, item resep, dan **menyetujui dosis** (`approved_by`).
2. **Dispense tetap dokter/paramedis.** RPC `dispense_prescription` dan trigger
   `prescriptions_guard_dispense` tidak diubah.
3. Pengecualian ini dibuka **serentak di tiga lapis**, bukan hanya UI:
   - UI: tombol/form di `/admin/pemeriksaan/[visitId]` dan `/admin/medis/[id]`.
   - Server Action: `guardStaff` di `src/app/admin/medis/actions.ts`.
   - RLS + trigger: migrasi `0064_admin_medical_writer.sql`
     (`medical_records_write`, `diagnoses_*`, `treatments_*`, `prescriptions_*`,
     `prescription_items_*`, dan `app.check_dose_approver`).
4. **"Ubah" tetap bukan UPDATE.** Isi klinis tidak pernah ditimpa; koreksi =
   baris baru dengan `supersedes_id` + `change_note` (ADR 0008). Trigger
   `medical_record_guard` tidak dilonggarkan.
5. Setiap aksi tetap menulis `audit_logs` dengan `actor_id` dan `actor_role`
   sebenarnya, sehingga jejak "admin menulis" terlihat jelas.

## Konsekuensi

**Positif**

- Operasional tidak berhenti saat dokter berhalangan; satu klinik tetap bisa
  menyelesaikan kunjungan.
- Jejak audit membedakan penulis dokter vs admin tanpa mengubah model data.

**Negatif / risiko**

- Admin bisa menulis keputusan klinis tanpa latar belakang medis. Mitigasi:
  `approved_by` tetap dicatat, audit log menampilkan peran pelaku, dan dispense
  tetap butuh dokter/paramedis.
- Matriks di ADR 0006 ("Tulis rekam medis: admin ❌") menjadi usang; ADR ini
  adalah amendemennya, bukan penghapusan aturan append-only.

## Aturan implementasi

- Menambah peran penulis baru di masa depan = ubah **ketiga lapis** sekaligus
  (UI, Server Action, RLS) dalam satu perubahan.
- Jangan memberi `admin` akses `dispense_prescription` atau mengubah trigger
  dispense tanpa ADR baru.
