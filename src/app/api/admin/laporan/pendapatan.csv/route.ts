import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/auth/audit";
import { getSession } from "@/lib/auth/session";
import { getRevenueReport } from "@/lib/db/billing";
import { canViewRevenueReport, assertRevenueReportDate, assertRevenueReportMonth } from "@/lib/domain/revenue-report";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/domain/billing";
import { todayWib } from "@/lib/domain/scheduling";

function date(value: string | null): string {
  try { return assertRevenueReportDate(value ?? todayWib()); } catch { return todayWib(); }
}

function month(value: string | null): string {
  try { return assertRevenueReportMonth(value ?? todayWib().slice(0, 7)); } catch { return todayWib().slice(0, 7); }
}

function csvValue(value: string | number): string { return `"${String(value).replaceAll('"', '""')}"`; }

export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.staff || !canViewRevenueReport(session.staff.role)) return NextResponse.json({ message: "Akses ditolak." }, { status: 403 });

  const params = new URL(request.url).searchParams;
  const mode = params.get("mode") === "month" ? "month" : "day";
  const selectedDate = date(params.get("date"));
  const selectedMonth = month(params.get("month"));
  const from = mode === "month" ? `${selectedMonth}-01` : selectedDate;
  const [year, monthNumber] = selectedMonth.split("-").map(Number);
  const to = mode === "month" ? new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10) : selectedDate;
  const report = await getRevenueReport({ from, to, serviceId: params.get("service") || undefined, doctorId: params.get("doctor") || undefined, groupBy: "day" });

  const csv = [
    ["Tanggal WIB", "Waktu WIB", "Invoice", "Metode", "Nominal"].map(csvValue).join(","),
    ...report.payments.map((payment) => [
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(payment.paid_at)),
      new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(payment.paid_at)),
      payment.invoice_number,
      PAYMENT_METHOD_LABEL[payment.method as PaymentMethod] ?? payment.method,
      payment.amount,
    ].map(csvValue).join(",")),
  ].join("\n");

  await writeAudit({ actorId: session.staff.id, actorRole: session.staff.role, action: "report.revenue.export", entityType: "payments", after: { from, to, total: report.total, payment_count: report.payments.length } });
  return new NextResponse(csv, { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="laporan-pendapatan-${mode === "month" ? selectedMonth : selectedDate}.csv"`, "Cache-Control": "private, no-store" } });
}
