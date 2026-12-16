import { FormSheet } from "@/components/form-sheet";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, CreditCard, Printer, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import {
  getInvoiceSummary,
  listInvoiceItems,
  listPayments,
  listSellableDrugs,
  type PaymentRow,
} from "@/lib/db/billing";
import {
  INVOICE_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  invoiceItemDisplayName,
  remainingAmount,
  type InvoiceStatus,
  type PaymentMethod,
} from "@/lib/domain/billing";
import { formatRupiah } from "@/lib/domain/money";
import { VISIT_STATUS_LABEL, type VisitStatus } from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { AddInvoiceItemForm, CompleteVisitButton, InvoiceItemLabelEditor, InvoiceItemPriceEditor, InvoiceItemQuantityEditor, InvoiceItemRemoveButton, PaymentForm, SellDrugForm, VoidInvoiceButton } from "../forms";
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

function PaymentStatus({ payment }: { payment: PaymentRow }) {
  const tone =
    payment.status === "confirmed"
      ? "border-success/40 bg-success/10 text-success"
      : payment.status === "failed"
        ? "border-destructive/40 bg-destructive/10 text-destructive"
        : "border-warning/40 bg-warning/10 text-warning";
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", tone)}>
      {payment.status}
    </Badge>
  );
}

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { id } = await params;

  const invoice = await getInvoiceSummary(id);
  if (!invoice) notFound();

  const [items, payments] = await Promise.all([
    listInvoiceItems(invoice.id),
    listPayments(invoice.id),
  ]);

  const remaining = remainingAmount(invoice);
  const isCashier = CASHIER_ROLES.includes(staff.role);
  const hasPayment = payments.some(
    (payment) => payment.status === "pending" || payment.status === "confirmed",
  );
  const editable =
    invoice.status !== "paid" &&
    invoice.status !== "void" &&
    invoice.paid_amount === 0 &&
    !hasPayment;
  const canEditFinancials = isCashier && editable;
  const sellableDrugs = canEditFinancials ? await listSellableDrugs() : [];
  const payable = invoice.status !== "paid" && invoice.status !== "void" && remaining > 0;
  const status = (invoice.status in INVOICE_STATUS_LABEL ? invoice.status : "draft") as InvoiceStatus;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="-ml-2 mb-2" asChild>
          <BackLink href="/admin/kasir">
            <ArrowLeft className="size-4" />
            Kembali
          </BackLink>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-2xl font-semibold tabular-nums">{invoice.number}</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {invoice.pet_name ?? "—"} · {invoice.client_name} ·{" "}
              <span className="tabular">{invoice.client_phone}</span>
            </p>
            <p className="text-muted-foreground mt-0.5 text-xs">
              Dibuat {formatWib(invoice.created_at)} ·{" "}
              {invoice.visit_id
                ? `Kunjungan ${
                    invoice.queue_number
                      ? `antrean ${String(invoice.queue_number).padStart(2, "0")}`
                      : "tanpa antrean"
                  }${
                    invoice.visit_status
                      ? ` · ${VISIT_STATUS_LABEL[invoice.visit_status as VisitStatus] ?? invoice.visit_status}`
                      : ""
                  }`
                : "Invoice manual"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                "whitespace-nowrap",
                status === "paid" && "border-success/40 bg-success/10 text-success",
                status === "partial" && "border-warning/40 bg-warning/10 text-warning",
                status === "issued" && "border-info/40 bg-info/10 text-info",
                status === "void" && "border-destructive/40 bg-destructive/10 text-destructive",
              )}
            >
              {INVOICE_STATUS_LABEL[status]}
            </Badge>
            <Button asChild size="sm" variant="outline">
              <Link href={`/admin/kasir/${invoice.id}/struk?format=58`}>
                <Printer className="size-3.5" />
                Lihat invoice
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total tagihan</CardDescription>
            <CardTitle className="font-heading text-2xl tabular-nums">{formatRupiah(invoice.total)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Terbayar</CardDescription>
            <CardTitle className="font-heading text-2xl tabular-nums">{formatRupiah(invoice.paid_amount)}</CardTitle>
          </CardHeader>
        </Card>
        <Card className={cn(remaining > 0 && "border-warning/40")}>
          <CardHeader className="pb-2">
            <CardDescription>Sisa</CardDescription>
            <CardTitle className={cn("font-heading text-2xl tabular-nums", remaining > 0 && "text-warning")}>
              {formatRupiah(remaining)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rincian item</CardTitle>
          <CardDescription>
            {editable
              ? "Nama tampilan bisa diubah semua staf; harga dan jumlah hanya kasir. Item obat memotong stok dan jumlahnya terkunci. Semua terkunci setelah pembayaran pertama."
              : "Item terkunci karena sudah ada pembayaran atau invoice ditutup."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {items.length === 0 ? (
            <p className="text-muted-foreground py-4 text-center text-sm">Belum ada item.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] sm:text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="pb-2 pr-2 sm:pr-4">Keterangan</th>
                    <th className="pb-2 pr-2 text-right sm:pr-4">Harga</th>
                    <th className="pb-2 pr-2 text-right sm:pr-4">Jumlah</th>
                    <th className="hidden pb-2 pr-2 text-right sm:table-cell sm:pr-4">Subtotal</th>
                    {canEditFinancials && (
                      <th className="hidden pb-2 text-right sm:table-cell">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-t align-middle">
                      <td className="py-2.5 pr-2 sm:pr-4">
                        {editable ? (
                          <InvoiceItemLabelEditor
                            itemId={item.id}
                            label={item.label}
                            description={item.description}
                          />
                        ) : (
                          <p className="font-medium">{invoiceItemDisplayName(item)}</p>
                        )}
                        {item.label && (
                          <p className="text-muted-foreground text-xs">Asli: {item.description}</p>
                        )}
                        {item.ref_type && (
                          <p className="text-muted-foreground text-xs">
                            {item.ref_type === "drug" ? "Obat · stok dipotong" : item.ref_type}
                          </p>
                        )}
                        {/* Di HP kolom Aksi disembunyikan; tombol pindah ke sini. */}
                        {canEditFinancials && (
                          <div className="mt-1 sm:hidden">
                            <InvoiceItemRemoveButton
                              itemId={item.id}
                              stockLocked={item.ref_type === "drug"}
                            />
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-2 text-right tabular-nums sm:pr-4">
                        {canEditFinancials ? (
                          <InvoiceItemPriceEditor
                            itemId={item.id}
                            unitPrice={item.unit_price}
                            quantity={item.quantity}
                            display={
                              item.unit_price === 0 ? (
                                <span
                                  className="text-warning"
                                  title="Belum bertarif — isi harga sebelum menerima pembayaran"
                                >
                                  Belum bertarif
                                </span>
                              ) : (
                                formatRupiah(item.unit_price)
                              )
                            }
                          />
                        ) : item.unit_price === 0 ? (
                          <span className="text-warning" title="Belum bertarif — isi harga sebelum menerima pembayaran">
                            Belum bertarif
                          </span>
                        ) : (
                          formatRupiah(item.unit_price)
                        )}
                      </td>
                      <td className="py-2.5 pr-2 text-right tabular-nums sm:pr-4">
                        {canEditFinancials ? (
                          <InvoiceItemQuantityEditor
                            itemId={item.id}
                            unitPrice={item.unit_price}
                            quantity={item.quantity}
                            stockLocked={item.ref_type === "drug"}
                          />
                        ) : (
                          item.quantity
                        )}
                      </td>
                      <td className="hidden py-2.5 pr-2 text-right font-medium tabular-nums sm:table-cell sm:pr-4">
                        {formatRupiah(item.line_total)}
                      </td>
                      {canEditFinancials && (
                        <td className="hidden py-2.5 text-right sm:table-cell">
                          <InvoiceItemRemoveButton
                            itemId={item.id}
                            stockLocked={item.ref_type === "drug"}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="ml-auto w-full max-w-xs space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="tabular-nums">{formatRupiah(invoice.subtotal)}</span>
            </div>
            {invoice.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Diskon</span>
                <span className="tabular-nums">−{formatRupiah(invoice.discount)}</span>
              </div>
            )}
            {invoice.tax > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pajak</span>
                <span className="tabular-nums">{formatRupiah(invoice.tax)}</span>
              </div>
            )}
            <div className="flex justify-between border-t pt-1 font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formatRupiah(invoice.total)}</span>
            </div>
          </div>

          {canEditFinancials && (
            <div className="flex flex-wrap gap-2">
              <FormSheet label="Tambah item" title="Tambah item manual" variant="outline" size="sm">
                <AddInvoiceItemForm invoiceId={invoice.id} />
              </FormSheet>
              <FormSheet
                label="Jual obat"
                title="Jual obat"
                description="Stok dipotong dari batch paling cepat kedaluwarsa. Jumlah obat terkunci setelah disimpan."
                variant="outline"
                size="sm"
              >
                <SellDrugForm invoiceId={invoice.id} drugs={sellableDrugs} />
              </FormSheet>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="size-4" />
            Pembayaran ({payments.length})
          </CardTitle>
           <CardDescription>
             Status invoice hanya berubah lewat pembayaran yang tercatat.
            </CardDescription>
            <p className="text-muted-foreground text-xs">Untuk QRIS statis, cocokkan nominal + waktu + nama pengirim dengan mutasi rekening sebelum mencatat pembayaran.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {payments.length === 0 ? (
            <p className="text-muted-foreground py-2 text-center text-sm">Belum ada pembayaran.</p>
          ) : (
            <>
              {/* Mobile: baris ringkas; tabel 5 kolom tidak muat di HP. */}
              <ul className="divide-y lg:hidden">
                {payments.map((payment) => (
                  <li key={payment.id} className="space-y-1 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-muted-foreground text-xs tabular-nums">
                        {formatWib(payment.paid_at ?? payment.created_at)}
                      </p>
                      <p className="font-medium tabular-nums">
                        {formatRupiah(payment.amount)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span>{paymentMethodLabel(payment.method)}</span>
                      <PaymentStatus payment={payment} />
                    </div>
                    {payment.notes && (
                      <p className="text-muted-foreground text-xs">{payment.notes}</p>
                    )}
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="pb-2 pr-4">Waktu</th>
                    <th className="pb-2 pr-4">Metode</th>
                    <th className="pb-2 pr-4 text-right">Nominal</th>
                    <th className="pb-2 pr-4">Status</th>
                    <th className="pb-2">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} className="border-t">
                      <td className="py-2.5 pr-4 whitespace-nowrap text-muted-foreground">
                        {formatWib(payment.paid_at ?? payment.created_at)}
                      </td>
                      <td className="py-2.5 pr-4">{paymentMethodLabel(payment.method)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{formatRupiah(payment.amount)}</td>
                      <td className="py-2.5 pr-4">
                        <PaymentStatus payment={payment} />
                      </td>
                      <td className="py-2.5 text-muted-foreground text-xs">{payment.notes ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}

          {payable && canEditFinancials && (
            <div className="rounded-lg border p-4">
              <p className="mb-1 flex items-center gap-2 text-sm font-medium">
                <CreditCard className="size-4" />
                Catat pembayaran
              </p>
              <p className="text-muted-foreground mb-3 text-xs">
                Sisa tagihan {formatRupiah(remaining)}. Pembayaran tidak boleh melebihi sisa.
              </p>
              <PaymentForm
                invoiceId={invoice.id}
                remaining={remaining}
                paymentKey={crypto.randomUUID()}
              />
            </div>
          )}

          {canEditFinancials && staff.role === "admin" && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
              <p className="text-muted-foreground text-xs">
                Invoice dibuat keliru? Batalkan selama belum ada pembayaran.
              </p>
              <VoidInvoiceButton invoiceId={invoice.id} />
            </div>
          )}

          {invoice.status === "paid" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/30 bg-success/5 px-3 py-2">
              <p className="text-sm text-success">
                Invoice lunas. Struk siap dicetak dalam format 58 mm, 80 mm, atau A5.
              </p>
              {isCashier && invoice.visit_id && invoice.visit_status === "paid" && (
                <CompleteVisitButton invoiceId={invoice.id} />
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
