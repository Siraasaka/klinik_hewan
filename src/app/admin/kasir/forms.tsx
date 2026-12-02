"use client";

import { useActionState, useState } from "react";
import { Ban, PlusCircle, ReceiptText, Save, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/action";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/lib/domain/billing";
import {
  PERIOD_GRANULARITIES,
  PERIOD_LABEL,
  fitPeriodValue,
  type PeriodGranularity,
} from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import {
  addInvoiceItemAction,
  createInvoiceAction,
  recordPaymentAction,
  removeInvoiceItemAction,
  updateInvoiceItemAction,
  voidInvoiceAction,
} from "./actions";

const INITIAL: FormState = { ok: false };

function FieldError({ error }: { error?: string[] }) {
  if (!error?.length) return null;
  return (
    <p role="alert" className="text-destructive text-xs">
      {error[0]}
    </p>
  );
}

function Field({
  label,
  htmlFor,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string[];
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <FieldError error={error} />
    </div>
  );
}

function FormAlert({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p
      role="alert"
      className={cn(
        "rounded-lg border px-3 py-2 text-sm",
        state.ok
          ? "border-primary/30 bg-primary/5 text-primary"
          : "border-destructive/30 bg-destructive/10 text-destructive",
      )}
    >
      {state.message}
    </p>
  );
}

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-lg border border-input bg-card md:h-9 px-2.5 text-sm outline-none",
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        "aria-invalid:border-destructive dark:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}

const PERIOD_INPUT: Record<PeriodGranularity, "date" | "month" | "year"> = {
  day: "date",
  month: "month",
  year: "year",
};

const PERIOD_FIELD_LABEL: Record<PeriodGranularity, string> = {
  day: "Tanggal",
  month: "Bulan",
  year: "Tahun",
};

/**
 * Filter kasir: pencarian + periode harian/bulanan/tahunan. GET biasa supaya
 * hasilnya bisa di-bookmark dan `Pagination` tinggal mempertahankan parameternya.
 */
export function PeriodFilterForm({
  period,
  value,
  query,
}: {
  period: PeriodGranularity;
  value: string;
  query: string;
}) {
  const [granularity, setGranularity] = useState<PeriodGranularity>(period);
  const [picked, setPicked] = useState(value);

  return (
    <form action="/admin/kasir" className="flex flex-wrap items-end gap-2">
      <label className="space-y-1 text-xs">
        <span className="text-muted-foreground block font-medium">Cari</span>
        <Input
          name="q"
          defaultValue={query}
          placeholder="No. invoice, hewan, klien, HP"
          className="h-8 w-56"
        />
      </label>

      <label className="space-y-1 text-xs">
        <span className="text-muted-foreground block font-medium">Periode</span>
        <NativeSelect
          value={granularity}
          onChange={(event) => {
            const next = PERIOD_GRANULARITIES.find(
              (item) => item === event.target.value,
            );
            if (!next) return;
            setGranularity(next);
            setPicked(fitPeriodValue(next, picked));
          }}
          className="h-8 md:h-8"
        >
          {PERIOD_GRANULARITIES.map((item) => (
            <option key={item} value={item}>
              {PERIOD_LABEL[item]}
            </option>
          ))}
        </NativeSelect>
      </label>

      <label className="space-y-1 text-xs">
        <span className="text-muted-foreground block font-medium">
          {PERIOD_FIELD_LABEL[granularity]}
        </span>
        <input
          type={PERIOD_INPUT[granularity]}
          name="value"
          value={picked}
          onChange={(event) => setPicked(event.target.value)}
          className="border-input h-8 rounded-lg border bg-transparent px-2.5 text-sm"
        />
      </label>

      <Button type="submit" size="sm" variant="outline">
        <Search className="size-3.5" />
        Tampilkan
      </Button>
    </form>
  );
}

/** Tombol buat invoice dari satu kunjungan. */
export function CreateInvoiceButton({ visitId }: { visitId: string }) {
  const [state, action, pending] = useActionState(createInvoiceAction, INITIAL);

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="visit_id" value={visitId} />
      <Button type="submit" size="sm" disabled={pending}>
        <ReceiptText className="size-3.5" />
        {pending ? "Membuat…" : "Buat invoice"}
      </Button>
      {state.message && !state.ok && (
        <p role="alert" className="text-destructive max-w-52 text-right text-xs">
          {state.message}
        </p>
      )}
    </form>
  );
}

/** Form pembayaran tunai/transfer/QRIS. */
export function PaymentForm({
  invoiceId,
  remaining,
  paymentKey,
}: {
  invoiceId: string;
  remaining: number;
  paymentKey: string;
}) {
  const [state, action, pending] = useActionState(recordPaymentAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <input type="hidden" name="idempotency_key" value={paymentKey} />
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nominal (Rp)" htmlFor="amount" error={state.errors?.amount}>
          <Input
            id="amount"
            name="amount"
            type="number"
            min={1}
            max={remaining}
            step={1}
            inputMode="numeric"
            defaultValue={remaining > 0 ? remaining : undefined}
            required
          />
        </Field>

        <Field label="Metode" htmlFor="method" error={state.errors?.method}>
          <NativeSelect id="method" name="method" defaultValue="cash">
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {PAYMENT_METHOD_LABEL[method]}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Catatan (opsional)" htmlFor="notes" error={state.errors?.notes} className="sm:col-span-2">
          <Textarea
            id="notes"
            name="notes"
            rows={2}
            maxLength={300}
            placeholder="Nomor referensi transfer, keterangan DP, dll."
          />
        </Field>
      </div>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        <Save className="size-4" />
        {pending ? "Menyimpan…" : "Catat pembayaran"}
      </Button>
    </form>
  );
}

/** Tambah item manual sebelum pembayaran. */
export function AddInvoiceItemForm({ invoiceId }: { invoiceId: string }) {
  const [state, action, pending] = useActionState(addInvoiceItemAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-12">
        <Field
          label="Keterangan"
          htmlFor="description"
          error={state.errors?.description}
          className="sm:col-span-6"
        >
          <Input
            id="description"
            name="description"
            maxLength={160}
            placeholder="Mis. Tindakan tambahan, obat luar, biaya administrasi"
            required
          />
        </Field>

        <Field label="Harga (Rp)" htmlFor="unit_price" error={state.errors?.unit_price} className="sm:col-span-3">
          <Input
            id="unit_price"
            name="unit_price"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={0}
            required
          />
        </Field>

        <Field label="Jumlah" htmlFor="quantity" error={state.errors?.quantity} className="sm:col-span-2">
          <Input
            id="quantity"
            name="quantity"
            type="number"
            min={1}
            max={999}
            step={1}
            inputMode="numeric"
            defaultValue={1}
            required
          />
        </Field>

        <div className="flex items-end sm:col-span-1">
          <Button type="submit" size="icon" disabled={pending} aria-label="Tambah item">
            <PlusCircle className="size-4" />
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Ubah harga/jumlah satu item + hapus item. */
export function InvoiceItemEditor({
  itemId,
  unitPrice,
  quantity,
}: {
  itemId: string;
  unitPrice: number;
  quantity: number;
}) {
  const [state, action, pending] = useActionState(updateInvoiceItemAction, INITIAL);
  const [removeState, removeAction, removePending] = useActionState(
    removeInvoiceItemAction,
    INITIAL,
  );

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-end gap-1">
        <form action={action} className="flex items-center gap-1">
          <input type="hidden" name="item_id" value={itemId} />
          <Input
            name="unit_price"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={unitPrice}
            aria-label="Harga satuan"
            className="h-7 w-24 text-right tabular-nums"
          />
          <span className="text-muted-foreground text-xs">×</span>
          <Input
            name="quantity"
            type="number"
            min={1}
            max={999}
            step={1}
            inputMode="numeric"
            defaultValue={quantity}
            aria-label="Jumlah"
            className="h-7 w-14 text-right tabular-nums"
          />
          <Button type="submit" size="icon" variant="ghost" disabled={pending} aria-label="Simpan item">
            <Save className="size-3.5" />
          </Button>
        </form>

        <form action={removeAction}>
          <input type="hidden" name="item_id" value={itemId} />
          <Button
            type="submit"
            size="icon"
            variant="ghost"
            disabled={removePending}
            aria-label="Hapus item"
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </form>
      </div>
      {(state.message || removeState.message) && (
        <p
          role="alert"
          className={cn(
            "text-right text-xs",
            state.ok || removeState.ok ? "text-primary" : "text-destructive",
          )}
        >
          {state.message || removeState.message}
        </p>
      )}
    </div>
  );
}

/** Batalkan invoice yang belum dibayar. */
export function VoidInvoiceButton({ invoiceId }: { invoiceId: string }) {
  const [state, action, pending] = useActionState(voidInvoiceAction, INITIAL);

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        <Ban className="size-3.5" />
        {pending ? "Membatalkan…" : "Batalkan invoice"}
      </Button>
      {state.message && !state.ok && (
        <p role="alert" className="text-destructive max-w-52 text-right text-xs">
          {state.message}
        </p>
      )}
    </form>
  );
}
