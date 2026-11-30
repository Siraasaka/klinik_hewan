import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/auth/audit";
import { getSession } from "@/lib/auth/session";
import { listAllAuditLogs } from "@/lib/db/audit";
import { auditActionLabel, auditActorLabel, auditEntityLabel, toCsv } from "@/lib/domain/audit";
import { todayWib } from "@/lib/domain/scheduling";

const WIB = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "Asia/Jakarta",
});

export async function GET() {
  const session = await getSession();
  if (session?.staff?.role !== "admin") {
    return NextResponse.json({ message: "Akses ditolak." }, { status: 403 });
  }

  const rows = await listAllAuditLogs();
  const csv = toCsv(
    ["Waktu (WIB)", "Pengguna", "Peran", "Aksi", "Kode aksi", "Entitas", "ID entitas", "Sebelum", "Sesudah", "IP"],
    rows.map((row) => [
      WIB.format(new Date(row.created_at)),
      auditActorLabel(row.actor_name, row.actor_role),
      row.actor_role,
      auditActionLabel(row.action),
      row.action,
      auditEntityLabel(row.entity_type),
      row.entity_id,
      row.before,
      row.after,
      row.ip,
    ]),
  );

  await writeAudit({
    actorId: session.staff.id,
    actorRole: session.staff.role,
    action: "audit.export_csv",
    entityType: "audit_logs",
    after: { rows: rows.length },
  });

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-log-${todayWib()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
