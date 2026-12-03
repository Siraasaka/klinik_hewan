-- 0067 — Rapikan ACL lampiran rekam medis.
-- Default privilege Supabase memberi authenticated REFERENCES/TRIGGER/TRUNCATE
-- pada tabel baru. TRUNCATE melewati RLS dan DELETE policy, jadi cabut agar
-- lampiran benar-benar tidak bisa dihapus lewat Data API.

revoke truncate, references, trigger on public.medical_record_attachments
  from authenticated, anon;
