import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PrintButton } from "@/components/print-button";
import { requireStaff } from "@/lib/auth/session";
import {
  getClinicSettings,
  getInvoiceSummary,
  listInvoiceItems,
  listPayments,
} from "@/lib/db/billing";
import {
  PAYMENT_METHOD_LABEL,
  parseReceiptFormat,
  RECEIPT_FORMATS,
  remainingAmount,
  type PaymentMethod,
} from "@/lib/domain/billing";
import { formatRupiah } from "@/lib/domain/money";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { BackLink } from "@/components/back-link";

export const instant = false;

const CASHIER_ROLES: readonly StaffRole[] = ["admin", "receptionist"];

function formatWib(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function paymentMethodLabel(method: string): string {
  return method in PAYMENT_METHOD_LABEL
    ? PAYMENT_METHOD_LABEL[method as PaymentMethod]
    : method;
}

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ format?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { id } = await params;
  const { format } = await searchParams;
  const receiptFormat = parseReceiptFormat(format);
  const spec = RECEIPT_FORMATS[receiptFormat];

  if (!CASHIER_ROLES.includes(staff.role)) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <h1 className="font-heading text-2xl font-semibold">Struk</h1>
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="space-y-2 py-10 text-center">
            <ShieldAlert className="mx-auto size-10 text-warning" aria-hidden="true" />
            <p className="font-medium">Akses terbatas</p>
            <p className="text-muted-foreground text-sm">
              Struk hanya dapat dibuka oleh resepsionis, owner, dan admin.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const invoice = await getInvoiceSummary(id);
  if (!invoice) notFound();

  const [items, payments, clinic] = await Promise.all([
    listInvoiceItems(invoice.id),
    listPayments(invoice.id),
    getClinicSettings(),
  ]);

  const remaining = remainingAmount(invoice);
  const confirmedPayments = payments.filter((payment) => payment.status === "confirmed");

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <style>{`
        @page {
          size: ${spec.pageSize};
          margin: ${receiptFormat === "a5" ? "10mm" : "3mm"};
        }
        @media print {
          html, body {
            background: #fff !important;
          }
          .receipt-sheet {
            width: ${spec.widthMm}mm !important;
            max-width: none !important;
            box-shadow: none !important;
            border: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
        }
      `}</style>

      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <BackLink href={`/admin/kasir/${invoice.id}`}>
            <ArrowLeft className="size-4" />
            Kembali
          </BackLink>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {Object.values(RECEIPT_FORMATS).map((option) => (
            <Button
              key={option.key}
              asChild
              size="sm"
              variant={option.key === receiptFormat ? "default" : "outline"}
            >
              <Link href={`/admin/kasir/${invoice.id}/struk?format=${option.key}`}>
                {option.label}
              </Link>
            </Button>
          ))}
          <PrintButton />
        </div>
      </div>

      <div className="flex justify-center">
        <div
          className={cn(
            "receipt-sheet bg-white text-black shadow-sm ring-1 ring-black/10",
            receiptFormat === "a5" ? "p-8 text-sm" : "p-4 text-[11px] leading-snug",
          )}
          style={{ width: `${spec.widthMm}mm`, maxWidth: "100%" }}
        >
          <header className={cn("text-center", receiptFormat === "a5" ? "mb-6" : "mb-3")}>
            <p className={cn("font-heading font-semibold", receiptFormat === "a5" ? "text-xl" : "text-sm")}>
              {clinic?.name ?? "Klinik Hewan"}
            </p>
            {clinic?.tagline && <p className="text-black/70">{clinic.tagline}</p>}
            {clinic?.address && <p className="text-black/70">{clinic.address}</p>}
            {(clinic?.phone || clinic?.email) && (
              <p className="text-black/70">
                {[clinic?.phone, clinic?.email].filter(Boolean).join(" · ")}
              </p>
            )}
            <p className={cn("mt-2 font-semibold tracking-wide", receiptFormat === "a5" ? "text-base" : "text-xs")}>
              STRUK PEMBAYARAN
            </p>
          </header>

          <section className={cn("space-y-0.5", receiptFormat === "a5" ? "mb-4" : "mb-2")}>
            <div className="flex justify-between gap-2">
              <span className="text-black/70">No. invoice</span>
              <span className="font-medium tabular-nums">{invoice.number}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black/70">Tanggal</span>
              <span className="tabular-nums">{formatWib(invoice.issued_at ?? invoice.created_at)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black/70">Kasir</span>
              <span>{staff.full_name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black/70">Klien</span>
              <span>{invoice.client_name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black/70">Hewan</span>
              <span>{invoice.pet_name ?? "—"}</span>
            </div>
          </section>

          <div className="border-t border-dashed border-black/30" />

          <table className={cn("w-full", receiptFormat === "a5" ? "my-4" : "my-2")}>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-0.5 pr-2">
                    <p>{item.description}</p>
                    <p className="text-black/60">
                      {item.quantity} × {formatRupiah(item.unit_price)}
                    </p>
                  </td>
                  <td className="py-0.5 text-right whitespace-nowrap tabular-nums">
                    {formatRupiah(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-dashed border-black/30" />

          <section className={cn("space-y-0.5", receiptFormat === "a5" ? "my-4" : "my-2")}>
            <div className="flex justify-between gap-2">
              <span className="text-black/70">Subtotal</span>
              <span className="tabular-nums">{formatRupiah(invoice.subtotal)}</span>
            </div>
            {invoice.discount > 0 && (
              <div className="flex justify-between gap-2">
                <span className="text-black/70">Diskon</span>
                <span className="tabular-nums">−{formatRupiah(invoice.discount)}</span>
              </div>
            )}
            {invoice.tax > 0 && (
              <div className="flex justify-between gap-2">
                <span className="text-black/70">Pajak</span>
                <span className="tabular-nums">{formatRupiah(invoice.tax)}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formatRupiah(invoice.total)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black/70">Terbayar</span>
              <span className="tabular-nums">{formatRupiah(invoice.paid_amount)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black/70">Sisa</span>
              <span className="tabular-nums">{formatRupiah(remaining)}</span>
            </div>
          </section>

          <div className="border-t border-dashed border-black/30" />

          <section className={cn("space-y-0.5", receiptFormat === "a5" ? "my-4" : "my-2")}>
            <p className="font-medium">Pembayaran</p>
            {confirmedPayments.length === 0 ? (
              <p className="text-black/60">Belum ada pembayaran terkonfirmasi.</p>
            ) : (
              confirmedPayments.map((payment) => (
                <div key={payment.id} className="flex justify-between gap-2">
                  <span className="text-black/70">
                    {paymentMethodLabel(payment.method)} · {formatWib(payment.paid_at ?? payment.created_at)}
                  </span>
                  <span className="tabular-nums">{formatRupiah(payment.amount)}</span>
                </div>
              ))
            )}
          </section>

          <footer className={cn("border-t border-dashed border-black/30 pt-2 text-center", receiptFormat === "a5" ? "mt-6" : "mt-3")}>
            <p className="text-black/70">
              {clinic?.receipt_footer ?? "Terima kasih telah mempercayakan kesehatan hewan Anda kepada kami."}
            </p>
            <p className="mt-1 text-black/50">Struk {spec.label}</p>
          </footer>
        </div>
      </div>
    </div>
  );
}
