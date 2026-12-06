# Rekam medis: baca saja, ubah berversi, arsip

Revisi dari klien (1 Des 2026). Rekam medis = arsip catatan setelah pemeriksaan, bukan tempat menulis rekam medis baru.

## Perilaku sekarang

| Hal | Sebelumnya | Sekarang |
|---|---|---|
| Klik baris di menu Rekam medis | Masuk ruang Pemeriksaan (bisa tambah SOAP) | Buka `/admin/medis/[id]`, halaman baca saja |
| Tambah rekam medis | Bisa dari detail | Hanya dari menu Pemeriksaan |
| Ubah | Tidak ada | Tombol **Ubah** (dokter): simpan sebagai versi baru, **catatan perubahan wajib** |
| Riwayat | Tidak terlihat | **Riwayat perubahan**: Versi 1, 2, … bisa dibuka; versi lama tidak bisa diubah |
| Hapus | Tidak ada | **Arsipkan** (admin): alasan wajib + konfirmasi; soft delete, tab **Diarsipkan** + **Pulihkan** |
| Lampiran | Bisa diunggah dari halaman baca | Hanya dari ruang Pemeriksaan selama kunjungan aktif (`triaged`/`in_exam`/`treatment`) atau lewat form **Ubah**; halaman baca hanya daftar, unduh, dan arsip |

Daftar rekam medis hanya menampilkan versi terbaru tiap kunjungan. Rekam medis yang diarsipkan juga disembunyikan dari riwayat medis di detail hewan.

## Database (live: `0061_medical_record_amend_archive`; file repo: `0062_medical_record_amend_archive.sql`)

- Kolom baru `medical_records`: `change_note`, `archived_at`, `archived_by`, `archive_reason`.
- Trigger `app.medical_record_guard` diperbarui: isi klinis tetap tidak bisa di-UPDATE/DELETE; hanya kolom supersede & arsip yang boleh berubah.
- RPC `archive_medical_record(p_id, p_reason)` dan `restore_medical_record(p_id)`: security definer, hanya peran admin, hanya versi terbaru.
- Audit log: `medical_record.amend`, `medical_record.archive`, `medical_record.restore`.

## Catatan

- Diagnosis & tindakan tidak disalin ke versi baru; halaman detail menampilkannya dari seluruh versi kunjungan itu.
- Ruang Pemeriksaan tidak diubah (dokter masih bisa merevisi SOAP saat pemeriksaan).
