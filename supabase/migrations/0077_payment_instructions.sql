-- 0077 — Instruksi pembayaran di invoice (alur Krelos), diatur admin di Pengaturan.
-- Mis. nomor rekening/QRIS. Tampil di invoice yang belum lunas.

alter table public.clinic_settings
  add column if not exists payment_instructions text
    check (payment_instructions is null or char_length(payment_instructions) <= 600);
