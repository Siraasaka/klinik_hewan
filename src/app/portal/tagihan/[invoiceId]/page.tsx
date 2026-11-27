import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleAlert, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { getPortalInvoice, listPortalInvoiceItems } from "@/lib/db/portal";
import { INVOICE_STATUS_LABEL, type InvoiceStatus, remainingAmount } from "@/lib/domain/billing";
import { formatRupiah } from "@/lib/domain/money";
import { getPaymentProvider } from "@/lib/providers/payment";
import { redirect } from "next/navigation";


export const instant = false;

export default async function PortalInvoicePage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const session = await getSession();
  if (!session?.ownerId) redirect("/masuk");
  const { invoiceId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) notFound();

  const invoice = await getPortalInvoice(invoiceId);
  if (!invoice) notFound();
  const items = await listPortalInvoiceItems(invoice.id);
  const remaining = remainingAmount(invoice);
  const payable = remaining > 0 && invoice.status !== "paid" && invoice.status !== "void";
  const charge = payable
    ? await getPaymentProvider().createCharge({
        invoiceId: invoice.id,
        amount: remaining,
        method: "qris",
        idempotencyKey: `portal-${invoice.id}`,
      })
    : null;
  const status = (invoice.status in INVOICE_STATUS_LABEL ? invoice.status : "draft") as InvoiceStatus;

  return <div className="mx-auto max-w-3xl space-y-5">
    <Button variant="ghost" size="sm" className="-ml-2" asChild><Link href="/portal/tagihan"><ArrowLeft className="size-4" />Tagihan</Link></Button>
    <div><h1 className="font-heading text-2xl font-semibold">{invoice.number}</h1><p className="text-muted-foreground text-sm">{invoice.pet_name ?? "Kunjungan"} · {INVOICE_STATUS_LABEL[status]}</p></div>
    <Card><CardHeader><CardTitle className="text-base">Rincian tagihan</CardTitle></CardHeader><CardContent className="space-y-2">
      {items.map((item) => <div key={item.id} className="flex justify-between gap-4 border-b py-2 text-sm"><span>{item.description} × {item.quantity}</span><span className="tabular-nums">{formatRupiah(item.line_total)}</span></div>)}
      <div className="flex justify-between pt-2 font-semibold"><span>Total</span><span className="tabular-nums">{formatRupiah(invoice.total)}</span></div>
      <div className="flex justify-between text-sm"><span>Sudah dibayar</span><span className="tabular-nums">{formatRupiah(invoice.paid_amount)}</span></div>
      <div className="flex justify-between text-sm font-semibold"><span>Sisa tagihan</span><span className="tabular-nums">{formatRupiah(remaining)}</span></div>
    </CardContent></Card>
    {payable && charge?.qrImageUrl ? <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><QrCode className="size-4" />Bayar dengan QRIS</CardTitle><CardDescription>Nominal yang harus dibayar: <strong className="tabular-nums">{formatRupiah(remaining)}</strong></CardDescription></CardHeader><CardContent className="space-y-3">{/* eslint-disable-next-line @next/next/no-img-element -- URL QRIS berasal dari konfigurasi operator. */}<img src={charge.qrImageUrl} alt="QRIS statis Klinik Hewan" className="mx-auto w-full max-w-xs rounded-lg border p-2" /><p className="text-sm">Scan QRIS ini, masukkan nominal persis {formatRupiah(remaining)}. Pembayaran diverifikasi kasir dari mutasi rekening; status portal diperbarui setelah kasir mencatat.</p><p className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"><CircleAlert className="size-4 shrink-0 text-warning" />Cocokkan nama merchant di aplikasi bank sebelum bayar.</p></CardContent></Card> : payable ? <Card className="border-warning/40"><CardContent className="py-5 text-sm">QRIS belum dikonfigurasi. Silakan bayar di kasir sebesar <strong className="tabular-nums">{formatRupiah(remaining)}</strong>.</CardContent></Card> : null}
  </div>;
}
