"use client";

import { useActionState } from "react";
import { PackagePlus, Save, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/action";
import type { BatchStockRow, DrugOption } from "@/lib/db/inventory";
import { cn } from "@/lib/utils";
import { adjustStockAction, receiveStockAction, updateMinStockAction, updateSellPriceAction } from "./actions";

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

function drugLabel(drug: DrugOption): string {
  const detail = [drug.form, drug.strength].filter(Boolean).join(" · ");
  return detail ? `${drug.name} — ${detail}` : drug.name;
}

function batchLabel(batch: BatchStockRow): string {
  const number = batch.batch_number ? `Batch ${batch.batch_number}` : "Tanpa nomor batch";
  return `${batch.drug_name} · ${number} · exp ${batch.expiry_date} · sisa ${batch.remaining} ${batch.unit}`;
}

export function ReceiveStockForm({
  drugs,
  today,
}: {
  drugs: DrugOption[];
  today: string;
}) {
  const [state, action, pending] = useActionState(receiveStockAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Obat"
          htmlFor="receive-drug"
          error={state.errors?.drug_id}
          className="sm:col-span-2"
        >
          <NativeSelect id="receive-drug" name="drug_id" required defaultValue="">
            <option value="" disabled>
              Pilih obat
            </option>
            {drugs.map((drug) => (
              <option key={drug.id} value={drug.id}>
                {drugLabel(drug)}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Nomor batch (opsional)" htmlFor="receive-batch" error={state.errors?.batch_number}>
          <Input
            id="receive-batch"
            name="batch_number"
            maxLength={60}
            placeholder="Mis. AMX-2026-01"
          />
        </Field>

        <Field label="Kedaluwarsa" htmlFor="receive-expiry" error={state.errors?.expiry_date}>
          <Input id="receive-expiry" name="expiry_date" type="date" min={today} required />
        </Field>

        <Field label="Jumlah masuk" htmlFor="receive-quantity" error={state.errors?.quantity}>
          <Input
            id="receive-quantity"
            name="quantity"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            placeholder="0"
            required
          />
        </Field>

        <Field label="Harga satuan (Rp)" htmlFor="receive-cost" error={state.errors?.unit_cost}>
          <Input
            id="receive-cost"
            name="unit_cost"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={0}
            required
          />
        </Field>

        <Field
          label="Pemasok (opsional)"
          htmlFor="receive-supplier"
          error={state.errors?.supplier}
          className="sm:col-span-2"
        >
          <Input id="receive-supplier" name="supplier" maxLength={120} placeholder="Nama distributor" />
        </Field>
      </div>

      <Button type="submit" disabled={pending || drugs.length === 0}>
        <PackagePlus className="size-4" />
        {pending ? "Menyimpan…" : "Terima stok"}
      </Button>
    </form>
  );
}

export function AdjustStockForm({ batches }: { batches: BatchStockRow[] }) {
  const [state, action, pending] = useActionState(adjustStockAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />

      <Field label="Batch" htmlFor="adjust-batch" error={state.errors?.batch_id}>
        <NativeSelect id="adjust-batch" name="batch_id" required defaultValue="">
          <option value="" disabled>
            Pilih batch
          </option>
          {batches.map((batch) => (
            <option key={batch.batch_id} value={batch.batch_id}>
              {batchLabel(batch)}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Arah" htmlFor="adjust-direction" error={state.errors?.direction}>
          <NativeSelect id="adjust-direction" name="direction" defaultValue="1">
            <option value="1">Tambah (+)</option>
            <option value="-1">Kurangi (−)</option>
          </NativeSelect>
        </Field>

        <Field label="Jumlah" htmlFor="adjust-quantity" error={state.errors?.quantity}>
          <Input
            id="adjust-quantity"
            name="quantity"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            required
          />
        </Field>
      </div>

      <Field label="Alasan" htmlFor="adjust-reason" error={state.errors?.reason}>
        <Textarea
          id="adjust-reason"
          name="reason"
          rows={2}
          maxLength={200}
          placeholder="Mis. hasil stock opname, kemasan rusak, obat tumpah"
          required
        />
      </Field>

      <Button type="submit" disabled={pending || batches.length === 0}>
        <SlidersHorizontal className="size-4" />
        {pending ? "Menyimpan…" : "Catat penyesuaian"}
      </Button>
    </form>
  );
}

export function SellPriceForm({ drugs }: { drugs: DrugOption[] }) {
  const [state, action, pending] = useActionState(updateSellPriceAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Obat" htmlFor="sell-price-drug" error={state.errors?.drug_id}>
          <NativeSelect id="sell-price-drug" name="drug_id" required defaultValue="">
            <option value="" disabled>
              Pilih obat
            </option>
            {drugs.map((drug) => (
              <option key={drug.id} value={drug.id}>
                {drugLabel(drug)}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Harga jual (Rp)" htmlFor="sell-price-value" error={state.errors?.sell_price}>
          <Input
            id="sell-price-value"
            name="sell_price"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            className="tabular-nums"
            required
          />
        </Field>
      </div>
      <p className="text-muted-foreground text-xs">
        Harga ini menjadi isian awal obat tersebut di keranjang kunjungan dan hanya bisa diubah staf farmasi. Harga item tetap bisa diubah di keranjang/tagihan.
      </p>

      <Button type="submit" variant="outline" disabled={pending || drugs.length === 0}>
        <Save className="size-4" />
        {pending ? "Menyimpan…" : "Simpan harga jual"}
      </Button>
    </form>
  );
}

export function MinStockForm({ drugs }: { drugs: DrugOption[] }) {
  const [state, action, pending] = useActionState(updateMinStockAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Obat" htmlFor="min-stock-drug" error={state.errors?.drug_id}>
          <NativeSelect id="min-stock-drug" name="drug_id" required defaultValue="">
            <option value="" disabled>
              Pilih obat
            </option>
            {drugs.map((drug) => (
              <option key={drug.id} value={drug.id}>
                {drugLabel(drug)}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Batas minimum" htmlFor="min-stock-value" error={state.errors?.min_stock}>
          <Input
            id="min-stock-value"
            name="min_stock"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={0}
            required
          />
        </Field>
      </div>

      <Button type="submit" variant="outline" disabled={pending || drugs.length === 0}>
        <Save className="size-4" />
        {pending ? "Menyimpan…" : "Simpan batas minimum"}
      </Button>
    </form>
  );
}
