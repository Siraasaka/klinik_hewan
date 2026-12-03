import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Satu-satunya lapisan akses database untuk lampiran rekam medis.
 * RLS pada medical_record_attachments mengikuti keterbacaan medical_records.
 */

export type MedicalRecordAttachmentRow = {
  id: string;
  medical_record_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  uploaded_by: string;
  archived_at: string | null;
  archived_by: string | null;
  archive_reason: string | null;
  created_at: string;
};

const COLUMNS =
  "id, medical_record_id, file_name, mime_type, size_bytes, storage_path, " +
  "uploaded_by, archived_at, archived_by, archive_reason, created_at";

/** Lampiran aktif (belum diarsipkan) untuk sekumpulan rekam medis. */
export async function listAttachmentsByRecordIds(
  recordIds: string[],
): Promise<MedicalRecordAttachmentRow[]> {
  if (recordIds.length === 0) return [];

  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("medical_record_attachments")
    .select(COLUMNS)
    .in("medical_record_id", recordIds)
    .is("archived_at", null)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Gagal memuat lampiran: ${error.message}`);
  return (data ?? []) as unknown as MedicalRecordAttachmentRow[];
}

export async function getAttachment(id: string): Promise<MedicalRecordAttachmentRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("medical_record_attachments")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat lampiran: ${error.message}`);
  return (data as MedicalRecordAttachmentRow | null) ?? null;
}

export async function insertAttachment(input: {
  medical_record_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  uploaded_by: string;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("medical_record_attachments")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Arsipkan baris lampiran (soft delete). File tetap tersimpan di bucket. */
export async function archiveAttachment(
  id: string,
  actorId: string,
  reason: string,
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("medical_record_attachments")
    .update({
      archived_at: new Date().toISOString(),
      archived_by: actorId,
      archive_reason: reason,
    })
    .eq("id", id)
    .is("archived_at", null);

  if (error) throw new Error(`Gagal mengarsipkan lampiran: ${error.message}`);
}
