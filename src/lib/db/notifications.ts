import { getSupabaseServerClient } from "@/lib/supabase/server";

export type OutboxRow = {
  id: string;
  to_phone: string;
  template_key: string | null;
  body: string;
  ref_type: string | null;
  status: "pending" | "processing" | "sent" | "failed" | "dead";
  attempts: number;
  scheduled_at: string;
  sent_at: string | null;
  last_error: string | null;
  created_at: string;
};

export async function listOutbox(status: string | null, limit = 100): Promise<OutboxRow[]> {
  const supabase = await getSupabaseServerClient();
  let query = supabase
    .from("notification_outbox")
    .select("id, to_phone, template_key, body, ref_type, status, attempts, scheduled_at, sent_at, last_error, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat pengingat: ${error.message}`);
  return (data ?? []) as OutboxRow[];
}

/** Jumlah per status (head request, tanpa baris). */
export async function countOutbox(): Promise<Record<OutboxRow["status"], number>> {
  const supabase = await getSupabaseServerClient();
  const statuses = ["pending", "processing", "sent", "failed", "dead"] as const;
  const counts = await Promise.all(
    statuses.map((status) =>
      supabase.from("notification_outbox").select("id", { count: "exact", head: true }).eq("status", status),
    ),
  );
  return Object.fromEntries(statuses.map((s, i) => [s, counts[i].count ?? 0])) as Record<OutboxRow["status"], number>;
}

/** RPC 0049: kembalikan pesan gagal/berhenti ke antrean. */
export async function requeueNotification(id: string): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.rpc("requeue_notification", { p_id: id });
  if (error) throw error;
}

/** RPC 0049: isi antrean pengingat hari ini sekarang (owner/admin). */
export async function runDailyNotificationsNow(): Promise<number> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("run_daily_notifications_now");
  if (error) throw error;
  return Number(data ?? 0);
}
