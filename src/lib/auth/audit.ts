import { isIP } from "node:net";
import { headers } from "next/headers";
import type { StaffRole } from "@/lib/nav";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type AuditEntry = {
  actorId: string;
  actorRole: StaffRole | "client";
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
};

export function auditRequestMeta(input: {
  realIp: string | null;
  forwardedFor: string | null;
  userAgent: string | null;
}): { ip: string | null; userAgent: string | null } {
  const forwarded = input.forwardedFor?.split(",").at(-1)?.trim();
  const candidate = (input.realIp ?? forwarded ?? "").slice(0, 64);
  const ip = isIP(candidate) ? candidate : "";
  return { ip: ip || null, userAgent: input.userAgent?.slice(0, 512) || null };
}

export async function writeAudit(entry: AuditEntry): Promise<void> {
  const supabase = await getSupabaseServerClient();
  let meta = { ip: null as string | null, userAgent: null as string | null };
  try {
    const requestHeaders = await headers();
    meta = auditRequestMeta({
      realIp: requestHeaders.get("x-real-ip"),
      forwardedFor: requestHeaders.get("x-forwarded-for"),
      userAgent: requestHeaders.get("user-agent"),
    });
  } catch {
  }

  const { error } = await supabase.from("audit_logs").insert({
    actor_id: entry.actorId,
    actor_role: entry.actorRole,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    before: entry.before ?? null,
    after: entry.after ?? null,
    ip: meta.ip,
    user_agent: meta.userAgent,
  });

  if (error) {
    console.error(`[audit] gagal mencatat ${entry.action}: ${error.message}`);
  }
}
