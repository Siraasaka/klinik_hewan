import type { StaffRole } from "@/lib/nav";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type StaffRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: StaffRole;
  title: string | null;
  active: boolean;
  created_at: string;
};

export async function listStaff(): Promise<StaffRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("staff")
    .select("id, full_name, email, phone, role, title, active, created_at")
    .order("active", { ascending: false })
    .order("full_name");
  if (error) throw new Error(`Gagal memuat pegawai: ${error.message}`);
  return (data ?? []).map((row) => ({
    ...row,
    email: row.email ?? "",
    phone: row.phone ?? "",
    created_at: String(row.created_at).slice(0, 10),
  })) as StaffRow[];
}

export async function getStaffRow(id: string): Promise<StaffRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("staff")
    .select("id, full_name, email, phone, role, title, active, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as StaffRow | null;
}

export async function updateStaffRow(
  id: string,
  patch: Partial<Pick<StaffRow, "full_name" | "role" | "title" | "active"> & { phone: string | null }>,
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("staff").update(patch).eq("id", id);
  if (error) throw error;
}

/** Jumlah akun pegawai yang dibuat aktor ini dalam 1 jam terakhir (rate limit spec §4.4). */
export async function countRecentStaffCreates(actorId: string): Promise<number> {
  const supabase = await getSupabaseServerClient();
  const { count } = await supabase
    .from("audit_logs")
    .select("id", { count: "exact", head: true })
    .eq("actor_id", actorId)
    .eq("action", "staff.create")
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  return count ?? 0;
}

/**
 * ID pegawai yang diundang tapi belum pernah masuk (belum klik "Gabung").
 * Butuh kunci server; tanpa itu dianggap semua sudah bergabung.
 */
export async function listPendingInviteIds(): Promise<Set<string>> {
  const admin = getSupabaseAdminClient();
  if (!admin) return new Set();
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) {
    console.error("[staff.pending]", error.message);
    return new Set();
  }
  return new Set(data.users.filter((u) => u.invited_at && !u.last_sign_in_at).map((u) => u.id));
}
