import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/auth/audit";
import { getSession } from "@/lib/auth/session";
import { getRevenueView } from "@/lib/db/revenue";
import { canViewRevenueReport } from "@/lib/domain/revenue-report";
import { resolveRevenuePeriod } from "@/lib/domain/revenue-view";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/domain/billing";

function csvValue(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.staff || !canViewRevenueReport(session.staff.role)) {
    return NextResponse.json({ message: "Akses ditolak." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const { mode, value } = resolveRevenuePeriod({
    mode: params.get("mode") ?? undefined,
    date: params.get("date") ?? undefined,
    month: params.get("month") ?? undefined,
    year: params.get("year") ?? undefined,
  });
  const query = (params.get("q") ?? "").trim();
  const serviceId = params.get("service") || undefined;
  const doctorId = params.get("doctor") || undefined;
  const { view } = await getRevenueView({
    mode,
    value,
    query,
    serviceId,
    doctorId,
  });

  const csv = [
    ["Tanggal WIB", "Waktu WIB", "Invoice", "Layanan", "Dokter", "Metode", "Nominal"]
      .map(csvValue)
      .join(","),
    ...view.payments.map((payment) =>
      [
        new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
          new Date(payment.paid_at),
        ),
        new Intl.DateTimeFormat("id-ID", {
          timeStyle: "short",
          timeZone: "Asia/Jakarta",
        }).format(new Date(payment.paid_at)),
        payment.invoice_number,
        payment.service_name ?? "",
        payment.doctor_name ?? "",
        PAYMENT_METHOD_LABEL[payment.method as PaymentMethod] ?? payment.method,
        payment.amount,
      ]
        .map(csvValue)
        .join(","),
    ),
  ].join("\n");

  await writeAudit({
    actorId: session.staff.id,
    actorRole: session.staff.role,
    action: "report.revenue.export",
    entityType: "payments",
    after: {
      from: view.from,
      to: view.to,
      mode,
      value,
      query: query || null,
      service_id: serviceId ?? null,
      doctor_id: doctorId ?? null,
      total: view.total,
      payment_count: view.count,
    },
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="laporan-pendapatan-${value}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
