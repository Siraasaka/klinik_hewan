import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/auth/audit";
import { getSession } from "@/lib/auth/session";
import { getRevenueReport } from "@/lib/db/billing";
import { canViewRevenueReport, assertRevenueReportDate, assertRevenueReportMonth } from "@/lib/domain/revenue-report";
import { formatRupiah } from "@/lib/domain/money";
import { todayWib } from "@/lib/domain/scheduling";

function date(value: string | null): string {
  try { return assertRevenueReportDate(value ?? todayWib()); } catch { return todayWib(); }
}

function month(value: string | null): string {
  try { return assertRevenueReportMonth(value ?? todayWib().slice(0, 7)); } catch { return todayWib().slice(0, 7); }
}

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

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.14, 0.16, 0.18);
  page.drawText("Laporan Pendapatan", { x: 42, y: 790, size: 20, font: bold, color: ink });
  page.drawText(`${mode === "month" ? `Bulan ${selectedMonth}` : `Tanggal ${selectedDate}`} · Pembayaran confirmed · WIB`, { x: 42, y: 768, size: 10, font, color: rgb(0.35, 0.38, 0.4) });
  page.drawText(`Total: ${formatRupiah(report.total)}`, { x: 42, y: 720, size: 16, font: bold, color: ink });
  page.drawText(`${report.payments.length} pembayaran`, { x: 42, y: 700, size: 10, font, color: rgb(0.35, 0.38, 0.4) });
  page.drawLine({ start: { x: 42, y: 680 }, end: { x: 553, y: 680 }, thickness: 1, color: rgb(0.82, 0.83, 0.84) });
  const headers = ["Waktu WIB", "Invoice", "Metode", "Nominal"];
  [42, 190, 315, 450].forEach((x, index) => page.drawText(headers[index], { x, y: 658, size: 9, font: bold, color: ink }));
  let y = 638;
  for (const payment of report.payments.slice(0, 34)) {
    const paidAt = new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(payment.paid_at));
    page.drawText(paidAt, { x: 42, y, size: 8, font, color: ink });
    page.drawText(payment.invoice_number, { x: 190, y, size: 8, font, color: ink });
    page.drawText(payment.method, { x: 315, y, size: 8, font, color: ink });
    page.drawText(formatRupiah(payment.amount), { x: 450, y, size: 8, font, color: ink });
    y -= 18;
  }
  if (report.payments.length > 34) page.drawText(`Menampilkan 34 dari ${report.payments.length} pembayaran. Gunakan CSV untuk data lengkap.`, { x: 42, y: 44, size: 8, font, color: rgb(0.35, 0.38, 0.4) });
  const bytes = await pdf.save();
  await writeAudit({ actorId: session.staff.id, actorRole: session.staff.role, action: "report.revenue.export_pdf", entityType: "payments", after: { from, to, total: report.total, payment_count: report.payments.length } });
  return new NextResponse(Buffer.from(bytes), { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="laporan-pendapatan-${mode === "month" ? selectedMonth : selectedDate}.pdf"`, "Cache-Control": "private, no-store" } });
}
