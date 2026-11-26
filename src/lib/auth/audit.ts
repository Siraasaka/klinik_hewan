import type { StaffRole } from "@/lib/nav";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type AuditEntry = {
  actorId: string;
  actorRole: StaffRole;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
};

/**
 * Audit log append-only. Kegagalan mencatat audit tidak boleh membatalkan
 * aksi utama yang sudah tersimpan, tetapi harus terlihat di log server.
 */
export async function writeAudit(entry: AuditEntry): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("audit_logs").insert({
    actor_id: entry.actorId,
    actor_role: entry.actorRole,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    before: entry.before ?? null,
    after: entry.after ?? null,
  });

  if (error) {
    console.error(`[audit] gagal mencatat ${entry.action}: ${error.message}`);
  }
}
