import { getSupabaseServerClient } from "@/lib/supabase/server";
import { PAGE_SIZE } from "@/lib/domain/pagination";

export type AuditLogRow = {
  id: number;
  actor_id: string | null;
  actor_role: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
};

export type AuditLogPage = {
  rows: AuditLogRow[];
  total: number;
};

/** Satu halaman audit log (terbaru dulu) + nama pelaku dari tabel staf. */
export async function listAuditLogs(page: number): Promise<AuditLogPage> {
  const supabase = await getSupabaseServerClient();
  const from = (page - 1) * PAGE_SIZE;

  const { data, count, error } = await supabase
    .from("audit_logs")
    .select(
      "id, actor_id, actor_role, action, entity_type, entity_id, before, after, ip, user_agent, created_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  if (error) throw new Error(`Gagal memuat audit log: ${error.message}`);

  const rows = (data ?? []) as Omit<AuditLogRow, "actor_name">[];
  const actorIds = [...new Set(rows.map((row) => row.actor_id).filter((id): id is string => Boolean(id)))];

  const names = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: staff, error: staffError } = await supabase
      .from("staff")
      .select("id, full_name")
      .in("id", actorIds);
    if (staffError) throw new Error(`Gagal memuat nama pelaku: ${staffError.message}`);
    for (const member of staff ?? []) {
      names.set(member.id as string, member.full_name as string);
    }
  }

  return {
    total: count ?? 0,
    rows: rows.map((row) => ({
      ...row,
      actor_name: row.actor_id ? (names.get(row.actor_id) ?? null) : null,
    })),
  };
}

/**
 * Semua audit log yang masih tersimpan (maks. satu bulan berkat retensi),
 * terlama dulu, untuk ekspor CSV. PostgREST membatasi 1000 baris per request.
 */
export async function listAllAuditLogs(): Promise<AuditLogRow[]> {
  const supabase = await getSupabaseServerClient();
  const rows: Omit<AuditLogRow, "actor_name">[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("audit_logs")
      .select("id, actor_id, actor_role, action, entity_type, entity_id, before, after, ip, user_agent, created_at")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`Gagal memuat audit log: ${error.message}`);
    rows.push(...((data ?? []) as Omit<AuditLogRow, "actor_name">[]));
    if (!data || data.length < 1000) break;
  }

  const { data: staff, error } = await supabase.from("staff").select("id, full_name");
  if (error) throw new Error(`Gagal memuat nama pelaku: ${error.message}`);
  const names = new Map((staff ?? []).map((m) => [m.id as string, m.full_name as string]));
  return rows.map((row) => ({ ...row, actor_name: row.actor_id ? (names.get(row.actor_id) ?? null) : null }));
}
