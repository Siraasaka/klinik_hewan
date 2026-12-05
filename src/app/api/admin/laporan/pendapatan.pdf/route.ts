import {
  PDFDocument,
  StandardFonts,
  closePath,
  fill,
  lineTo,
  moveTo,
  rgb,
  setFillingRgbColor,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/auth/audit";
import { getSession } from "@/lib/auth/session";
import { getRevenueView } from "@/lib/db/revenue";
import { canViewRevenueReport } from "@/lib/domain/revenue-report";
import { formatRupiah, formatRupiahCompact } from "@/lib/domain/money";
import {
  resolveRevenuePeriod,
  revenuePeriodLabel,
  type RevenueTrendPoint,
} from "@/lib/domain/revenue-view";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/domain/billing";
import {
  arcPolygon,
  areaPolygon,
  donutArcs,
  niceScale,
  type Point,
} from "@/lib/pdf/report-charts";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 42;
const CONTENT_RIGHT = PAGE_WIDTH - MARGIN;
const CONTENT_WIDTH = CONTENT_RIGHT - MARGIN;

const INK = rgb(0.14, 0.16, 0.18);
const MUTED = rgb(0.4, 0.43, 0.45);
const LINE = rgb(0.85, 0.86, 0.86);
const PANEL = rgb(0.97, 0.97, 0.96);
const PRIMARY = rgb(0.16, 0.42, 0.4);
const PRIMARY_SOFT = rgb(0.9, 0.95, 0.94);
const WHITE = rgb(1, 1, 1);
const DONUT_COLORS = [
  rgb(0.2, 0.47, 0.44),
  rgb(0.35, 0.55, 0.62),
  rgb(0.74, 0.56, 0.28),
  rgb(0.55, 0.42, 0.62),
  rgb(0.72, 0.35, 0.34),
  rgb(0.6, 0.6, 0.6),
];

const WAKTU = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

type Fonts = { font: PDFFont; bold: PDFFont };
type DonutSlice = { name: string; share: number; display: string; value: number };

function drawPolygon(page: PDFPage, points: Point[], color: ReturnType<typeof rgb>): void {
  if (points.length < 3) return;
  const [first, ...rest] = points;
  page.pushOperators(
    setFillingRgbColor(color.red, color.green, color.blue),
    moveTo(first.x, first.y),
    ...rest.map((point) => lineTo(point.x, point.y)),
    closePath(),
    fill(),
  );
}

function clip(text: string, font: PDFFont, size: number, width: number): string {
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  let value = text;
  while (value.length > 1 && font.widthOfTextAtSize(`${value}…`, size) > width) {
    value = value.slice(0, -1);
  }
  return `${value}…`;
}

function drawSection(
  page: PDFPage,
  title: string,
  y: number,
  fonts: Fonts,
): number {
  page.drawText(title, { x: MARGIN, y, size: 10, font: fonts.bold, color: INK });
  page.drawLine({
    start: { x: MARGIN, y: y - 6 },
    end: { x: CONTENT_RIGHT, y: y - 6 },
    thickness: 0.7,
    color: LINE,
  });
  return y - 20;
}

function drawTrend(
  page: PDFPage,
  trend: RevenueTrendPoint[],
  top: number,
  fonts: Fonts,
): number {
  const plotLeft = 104;
  const plotRight = CONTENT_RIGHT;
  const height = 100;
  const bottom = top - height;
  const { top: maxTop, ticks } = niceScale(trend.map((point) => point.total));
  const xAt = (index: number) =>
    trend.length === 1
      ? (plotLeft + plotRight) / 2
      : plotLeft + (index / (trend.length - 1)) * (plotRight - plotLeft);
  const yAt = (value: number) => bottom + (value / maxTop) * height;
  const points = trend.map((point, index) => ({
    x: xAt(index),
    y: yAt(point.total),
  }));

  drawPolygon(page, areaPolygon(points, bottom), PRIMARY_SOFT);

  for (const tick of ticks) {
    const y = yAt(tick);
    page.drawLine({
      start: { x: plotLeft, y },
      end: { x: plotRight, y },
      thickness: 0.5,
      color: LINE,
      dashArray: [2, 3],
    });
    const label = formatRupiahCompact(tick);
    page.drawText(label, {
      x: plotLeft - 4 - fonts.font.widthOfTextAtSize(label, 6.5),
      y: y - 2,
      size: 6.5,
      font: fonts.font,
      color: MUTED,
    });
  }

  for (let index = 1; index < points.length; index += 1) {
    page.drawLine({
      start: points[index - 1],
      end: points[index],
      thickness: 1.3,
      color: PRIMARY,
    });
  }

  const every = Math.max(1, Math.ceil(trend.length / 9));
  trend.forEach((point, index) => {
    if (index % every !== 0 && index !== trend.length - 1) return;
    const label = point.label;
    page.drawText(label, {
      x: xAt(index) - fonts.font.widthOfTextAtSize(label, 6.5) / 2,
      y: bottom - 12,
      size: 6.5,
      font: fonts.font,
      color: MUTED,
    });
  });

  return bottom;
}

function drawDonutCard(
  page: PDFPage,
  options: {
    x: number;
    top: number;
    width: number;
    title: string;
    centerValue: string;
    centerLabel: string;
    slices: DonutSlice[];
    fonts: Fonts;
  },
): number {
  const { x, top, width, title, centerValue, centerLabel, slices, fonts } = options;
  page.drawText(title, { x, y: top, size: 9.5, font: fonts.bold, color: INK });
  if (slices.length === 0) {
    page.drawText("Belum ada data.", {
      x,
      y: top - 34,
      size: 8,
      font: fonts.font,
      color: MUTED,
    });
    return top - 60;
  }

  const cx = x + 42;
  const cy = top - 45;
  const radius = 34;
  const arcs = donutArcs(slices.map((slice) => slice.value));
  arcs.forEach((arc, index) => {
    const gap = Math.min(0.02, (arc.end - arc.start) / 6);
    drawPolygon(
      page,
      arcPolygon(cx, cy, radius, { start: arc.start + gap, end: arc.end - gap }),
      DONUT_COLORS[index % DONUT_COLORS.length],
    );
  });
  page.drawCircle({ x: cx, y: cy, size: radius * 0.64, color: WHITE });
  page.drawText(centerValue, {
    x: cx - fonts.bold.widthOfTextAtSize(centerValue, 7.2) / 2,
    y: cy + 1,
    size: 7.2,
    font: fonts.bold,
    color: INK,
  });
  page.drawText(centerLabel, {
    x: cx - fonts.font.widthOfTextAtSize(centerLabel, 5.5) / 2,
    y: cy - 9,
    size: 5.5,
    font: fonts.font,
    color: MUTED,
  });

  let legendY = top - 18;
  slices.forEach((slice, index) => {
    page.drawRectangle({
      x: x + 86,
      y: legendY - 1,
      width: 5,
      height: 5,
      color: DONUT_COLORS[index % DONUT_COLORS.length],
    });
    page.drawText(clip(slice.name, fonts.font, 6.5, width - 128), {
      x: x + 95,
      y: legendY - 2,
      size: 6.5,
      font: fonts.font,
      color: INK,
    });
    page.drawText(`${slice.share}%`, {
      x: x + width - 16,
      y: legendY - 2,
      size: 6.5,
      font: fonts.font,
      color: MUTED,
    });
    legendY -= 10;
  });

  return top - 88;
}

const TABLE_COLUMNS = [
  { label: "Waktu WIB", x: MARGIN, width: 70 },
  { label: "Invoice", x: 118, width: 68 },
  { label: "Layanan", x: 192, width: 100 },
  { label: "Dokter", x: 298, width: 92 },
  { label: "Metode", x: 396, width: 52 },
  { label: "Nominal", x: 456, width: 97, align: "right" as const },
];

function drawTableHead(page: PDFPage, y: number, fonts: Fonts): void {
  for (const column of TABLE_COLUMNS) {
    const text = column.label;
    page.drawText(text, {
      x:
        column.align === "right"
          ? column.x + column.width - fonts.bold.widthOfTextAtSize(text, 7.5)
          : column.x,
      y,
      size: 7.5,
      font: fonts.bold,
      color: INK,
    });
  }
  page.drawLine({
    start: { x: MARGIN, y: y - 5 },
    end: { x: CONTENT_RIGHT, y: y - 5 },
    thickness: 0.7,
    color: LINE,
  });
}

function drawTableRow(
  page: PDFPage,
  y: number,
  cells: string[],
  fonts: Fonts,
): void {
  cells.forEach((value, index) => {
    const column = TABLE_COLUMNS[index];
    const text = clip(value, fonts.font, 7.5, column.width);
    page.drawText(text, {
      x:
        column.align === "right"
          ? column.x + column.width - fonts.font.widthOfTextAtSize(text, 7.5)
          : column.x,
      y,
      size: 7.5,
      font: fonts.font,
      color: INK,
    });
  });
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
  const { view, services, doctors } = await getRevenueView({
    mode,
    value,
    query,
    serviceId,
    doctorId,
  });

  const periodLabel = revenuePeriodLabel(mode, value);
  const serviceName = services.find((service) => service.id === serviceId)?.name;
  const doctorName = doctors.find((doctor) => doctor.id === doctorId)?.full_name;
  const filterSummary =
    [
      query ? `Cari "${query}"` : null,
      serviceName ? `Layanan: ${serviceName}` : null,
      doctorName ? `Dokter: ${doctorName}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || "Semua layanan · semua dokter";

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const fonts: Fonts = {
    font: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };

  page.drawText("Laporan Pendapatan", {
    x: MARGIN,
    y: 790,
    size: 20,
    font: fonts.bold,
    color: INK,
  });
  page.drawText(`Pembayaran confirmed · ${periodLabel} · WIB`, {
    x: MARGIN,
    y: 770,
    size: 9.5,
    font: fonts.font,
    color: MUTED,
  });
  page.drawText(filterSummary, {
    x: MARGIN,
    y: 757,
    size: 8,
    font: fonts.font,
    color: MUTED,
  });

  let cursor = 742;
  page.drawRectangle({
    x: MARGIN,
    y: cursor - 46,
    width: CONTENT_WIDTH,
    height: 46,
    color: PANEL,
  });
  page.drawText(`Total ${formatRupiah(view.total)}`, {
    x: MARGIN + 12,
    y: cursor - 24,
    size: 14,
    font: fonts.bold,
    color: INK,
  });
  page.drawText(
    `${view.count} transaksi · Rata-rata ${formatRupiah(view.average)}`,
    { x: MARGIN + 12, y: cursor - 39, size: 8, font: fonts.font, color: MUTED },
  );
  cursor -= 60;

  if (view.trend.length > 0) {
    cursor = drawSection(page, "Tren pendapatan", cursor, fonts);
    cursor = drawTrend(page, view.trend, cursor, fonts) - 20;
  }

  if (view.services.length > 0 || view.drugs.length > 0) {
    cursor = drawSection(page, "Komposisi", cursor, fonts);
    const cardWidth = (CONTENT_WIDTH - 11) / 2;
    const leftBottom = drawDonutCard(page, {
      x: MARGIN,
      top: cursor,
      width: cardWidth,
      title: "Pendapatan per layanan",
      centerValue: formatRupiahCompact(view.total),
      centerLabel: "TOTAL",
      slices: view.services.map((service) => ({
        name: service.name,
        share: service.share,
        display: formatRupiah(service.total),
        value: service.total,
      })),
      fonts,
    });
    const rightBottom = drawDonutCard(page, {
      x: MARGIN + cardWidth + 11,
      top: cursor,
      width: cardWidth,
      title: "Pemakaian obat",
      centerValue: `${view.drugs.reduce((sum, drug) => sum + drug.quantity, 0)} item`,
      centerLabel: "ITEM RESEP",
      slices: view.drugs.map((drug) => ({
        name: drug.name,
        share: drug.share,
        display: `${drug.quantity} item`,
        value: drug.quantity,
      })),
      fonts,
    });
    cursor = Math.min(leftBottom, rightBottom) - 16;
  }

  cursor = drawSection(page, "Rincian pembayaran", cursor, fonts);

  let activePage = page;
  drawTableHead(activePage, cursor, fonts);
  let rowY = cursor - 16;
  if (view.payments.length === 0) {
    activePage.drawText(
      view.hasRemovableFilters
        ? "Tidak ada pembayaran yang cocok dengan filter."
        : "Belum ada pembayaran confirmed pada rentang ini.",
      { x: MARGIN, y: rowY - 6, size: 8, font: fonts.font, color: MUTED },
    );
  }
  for (const payment of view.payments) {
    if (rowY < 54) {
      activePage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      activePage.drawText("Laporan Pendapatan", {
        x: MARGIN,
        y: 790,
        size: 14,
        font: fonts.bold,
        color: INK,
      });
      activePage.drawText("Rincian pembayaran (lanjutan)", {
        x: MARGIN,
        y: 774,
        size: 8,
        font: fonts.font,
        color: MUTED,
      });
      drawTableHead(activePage, 754, fonts);
      rowY = 738;
    }
    drawTableRow(
      activePage,
      rowY,
      [
        WAKTU.format(new Date(payment.paid_at)),
        payment.invoice_number,
        payment.service_name ?? "",
        payment.doctor_name ?? "",
        PAYMENT_METHOD_LABEL[payment.method as PaymentMethod] ?? payment.method,
        formatRupiah(payment.amount),
      ],
      fonts,
    );
    rowY -= 14;
  }

  const pages = pdf.getPages();
  pages.forEach((target, index) => {
    target.drawText(`Laporan pendapatan · ${periodLabel}`, {
      x: MARGIN,
      y: 24,
      size: 7.5,
      font: fonts.font,
      color: MUTED,
    });
    const label = `Halaman ${index + 1} dari ${pages.length}`;
    target.drawText(label, {
      x: CONTENT_RIGHT - fonts.font.widthOfTextAtSize(label, 7.5),
      y: 24,
      size: 7.5,
      font: fonts.font,
      color: MUTED,
    });
  });

  const bytes = await pdf.save();
  await writeAudit({
    actorId: session.staff.id,
    actorRole: session.staff.role,
    action: "report.revenue.export_pdf",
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
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="laporan-pendapatan-${value}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
