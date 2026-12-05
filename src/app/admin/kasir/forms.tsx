"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  CircleCheck,
  ListFilter,
  PlusCircle,
  ReceiptText,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/action";
import type { SellableDrug } from "@/lib/db/billing";
import type { OwnerPetOption } from "@/lib/db/patients";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/lib/domain/billing";
import {
  PERIOD_GRANULARITIES,
  PERIOD_LABEL,
  fitPeriodValue,
  todayWib,
  type PeriodGranularity,
} from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import { kasirHref } from "./href";
import {
  addInvoiceItemAction,
  completeVisitAction,
  createInvoiceAction,
  createManualInvoiceAction,
  recordPaymentAction,
  removeInvoiceItemAction,
  renameInvoiceItemAction,
  sellDrugAction,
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
 * Toolbar kasir gaya Notion: satu input cari (live, debounce 300 ms) dan satu
 * tombol Filter yang membuka popover periode. Tanpa JS, form GET tetap bekerja.
 */
export function KasirToolbar({
  period,
  value,
  query,
}: {
  period: PeriodGranularity;
  value: string;
  query: string;
}) {
  const router = useRouter();
  // Draft menempel pada nilai URL saat mulai diketik; begitu URL berubah
  // (debounce, filter, Back/Forward), draft basi otomatis diabaikan.
  const [searchDraft, setSearchDraft] = useState({ applied: query, text: query });
  const [valueDraft, setValueDraft] = useState({ applied: value, text: value });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const text = searchDraft.applied === query ? searchDraft.text : query;
  const picked = valueDraft.applied === value ? valueDraft.text : value;

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const commit = (next: { q?: string; period?: PeriodGranularity; value?: string }) => {
    // Pencarian tertunda tidak boleh menimpa perubahan periode yang lebih baru.
    if (timer.current) clearTimeout(timer.current);
    router.replace(
      kasirHref({
        q: next.q ?? text,
        period: next.period ?? period,
        value: next.value ?? picked,
      }),
      { scroll: false },
    );
  };

  const commitSearch = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () => commit({ q: next }),
      300,
    );
  };

  return (
    <form
      action="/admin/kasir"
      onSubmit={(event) => {
        // Enter menerapkan segera; GET form tetap jadi fallback tanpa JS.
        event.preventDefault();
        commit({ q: text });
      }}
      className="flex w-full items-center gap-2 sm:w-auto"
    >
      <input type="hidden" name="period" value={period} />
      <input type="hidden" name="value" value={picked} />

      <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          name="q"
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            setSearchDraft({ applied: query, text: next });
            commitSearch(next);
          }}
          placeholder="Cari invoice, hewan, klien, HP…"
          aria-label="Cari invoice, hewan, klien, atau nomor HP"
          autoComplete="off"
          className="h-9 pl-8"
        />
      </div>

      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 md:h-9">
            <ListFilter className="size-3.5" />
            Filter
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 space-y-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">Periode</p>
            <p className="text-muted-foreground text-xs">
              Pencarian tetap berlaku untuk seluruh arsip.
            </p>
          </div>

          <div
            role="group"
            aria-label="Granularitas periode"
            className="bg-muted grid grid-cols-3 gap-1 rounded-lg p-1"
          >
            {PERIOD_GRANULARITIES.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={item === period}
                onClick={() => {
                  const nextValue = fitPeriodValue(item, picked);
                  setValueDraft({ applied: value, text: nextValue });
                  commit({ period: item, value: nextValue });
                }}
                className={cn(
                  "h-7 rounded-md text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  item === period
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {PERIOD_LABEL[item]}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="kasir-period-value">{PERIOD_FIELD_LABEL[period]}</Label>
            <Input
              id="kasir-period-value"
              type={PERIOD_INPUT[period]}
              value={picked}
              onChange={(event) => {
                const next = event.target.value;
                setValueDraft({ applied: value, text: next });
                if (next) commit({ value: next });
              }}
              className="h-9"
            />
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            onClick={() => {
              const today = todayWib();
              setValueDraft({ applied: value, text: today });
              commit({ period: "day", value: today });
            }}
          >
            <RotateCcw className="size-3.5" />
            Reset ke hari ini
          </Button>
        </PopoverContent>
      </Popover>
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

/** Tombol invoice manual tanpa kunjungan/antrean. */
export function CreateManualInvoiceButton({ pets }: { pets: OwnerPetOption[] }) {
  return (
    <FormSheet
      label="Invoice manual"
      title="Buat invoice manual"
      description="Tanpa antrean atau kunjungan. Pilih hewan, lalu tambah item dan obat di halaman rincian."
      icon={<ReceiptText className="size-4" />}
      variant="outline"
      size="sm"
    >
      <ManualInvoiceForm pets={pets} />
    </FormSheet>
  );
}

function ManualInvoiceForm({ pets }: { pets: OwnerPetOption[] }) {
  const [state, action, pending] = useActionState(createManualInvoiceAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />

      {pets.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-6 text-center text-sm">
          Belum ada hewan terdaftar. Daftarkan klien dan hewan terlebih dahulu.
        </p>
      ) : (
        <Field label="Hewan & klien" htmlFor="manual-pet" error={state.errors?.pet_id}>
          <NativeSelect id="manual-pet" name="pet_id" required defaultValue="">
            <option value="" disabled>
              Pilih hewan…
            </option>
            {pets.map((pet) => (
              <option key={pet.pet_id} value={pet.pet_id}>
                {pet.pet_name} · {pet.client_name} · {pet.client_phone}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}

      <p className="text-muted-foreground text-xs">
        Invoice dibuat kosong. Setelah itu tambah layanan/item manual atau jual obat
        (stok obat otomatis dipotong).
      </p>

      <Button type="submit" disabled={pending || pets.length === 0} className="w-full sm:w-auto">
        <PlusCircle className="size-4" />
        {pending ? "Membuat…" : "Buat invoice"}
      </Button>
    </form>
  );
}

/** Tutup kunjungan setelah invoice lunas (paid → completed). */
export function CompleteVisitButton({ invoiceId }: { invoiceId: string }) {
  const [state, action, pending] = useActionState(completeVisitAction, INITIAL);

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <Button type="submit" size="sm" disabled={pending}>
        <CircleCheck className="size-3.5" />
        {pending ? "Menutup." : "Tandai selesai"}
      </Button>
      {state.message && (
        <p
          role="alert"
          className={
            state.ok ? "max-w-52 text-right text-xs text-success" : "text-destructive max-w-52 text-right text-xs"
          }
        >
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

/** Jual obat dari invoice; stok dipotong FEFO oleh RPC. */
export function SellDrugForm({
  invoiceId,
  drugs,
}: {
  invoiceId: string;
  drugs: SellableDrug[];
}) {
  const [state, action, pending] = useActionState(sellDrugAction, INITIAL);
  const [drugId, setDrugId] = useState(drugs[0]?.id ?? "");
  // Setelah stok obat habis, pilihan lama hilang dari daftar; pakai obat pertama.
  const selectedId = drugs.some((drug) => drug.id === drugId) ? drugId : (drugs[0]?.id ?? "");
  const selected = drugs.find((drug) => drug.id === selectedId);

  if (drugs.length === 0) {
    return (
      <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-6 text-center text-sm">
        Belum ada obat dengan stok tersedia. Terima stok di menu Farmasi terlebih dahulu.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-12">
        <Field label="Obat" htmlFor="drug_id" error={state.errors?.drug_id} className="sm:col-span-6">
          <NativeSelect
            id="drug_id"
            name="drug_id"
            value={selectedId}
            onChange={(event) => setDrugId(event.target.value)}
            required
          >
            {drugs.map((drug) => (
              <option key={drug.id} value={drug.id}>
                {drug.name}
                {drug.strength ? ` ${drug.strength}` : ""} · {drug.form} · sisa {drug.stock}{" "}
                {drug.unit}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Jumlah" htmlFor="drug_quantity" error={state.errors?.quantity} className="sm:col-span-2">
          <Input
            id="drug_quantity"
            name="quantity"
            type="number"
            min={1}
            max={selected?.stock ?? 999}
            step={1}
            inputMode="numeric"
            defaultValue={1}
            required
          />
        </Field>

        <Field
          label="Harga satuan (Rp)"
          htmlFor="drug_unit_price"
          error={state.errors?.unit_price}
          className="sm:col-span-4"
        >
          <Input
            id="drug_unit_price"
            name="unit_price"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={0}
            required
          />
        </Field>
      </div>

      <p className="text-muted-foreground text-xs">
        Stok {selected ? `${selected.stock} ${selected.unit}` : "—"} dipotong dari batch
        paling cepat kedaluwarsa. Jumlah item obat terkunci setelah disimpan.
      </p>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        <PlusCircle className="size-4" />
        {pending ? "Menjual…" : "Jual obat"}
      </Button>
    </form>
  );
}

/**
 * Edit langsung di teks yang sudah tampil: klik teks -> input kecil + simpan/batal.
 * Semua nilai lain ikut dikirim lewat hidden field, jadi server action tetap utuh.
 */
function InlineEditor({
  saveAction,
  name,
  display,
  defaultValue,
  hidden,
  ariaLabel,
  inputProps,
  align = "left",
  displayClassName,
  inputClassName,
}: {
  saveAction: (prev: FormState, formData: FormData) => Promise<FormState>;
  name: string;
  display: React.ReactNode;
  defaultValue: string | number;
  hidden?: Record<string, string | number>;
  ariaLabel: string;
  inputProps?: Omit<React.ComponentProps<"input">, "name" | "defaultValue">;
  align?: "left" | "right";
  displayClassName?: string;
  inputClassName?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setEditing(false);
    setError(null);
    startTransition(async () => {
      const result = await saveAction(INITIAL, formData);
      if (!result.ok) {
        setError(result.message ?? "Perubahan gagal disimpan.");
        setEditing(true);
      }
    });
  }

  const alignClass = align === "right" ? "justify-end text-right" : "justify-start text-left";

  if (!editing) {
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setEditing(true);
          }}
          title={`Klik untuk mengubah ${ariaLabel}`}
          aria-label={`Ubah ${ariaLabel}`}
          className={cn(
            "rounded-sm underline decoration-muted-foreground/40 decoration-dotted underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
            displayClassName,
          )}
        >
          {display}
        </button>
        {error && (
          <p role="alert" className={cn("text-destructive mt-1 text-xs", alignClass)}>
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      action={handleSubmit}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          setEditing(false);
        }
      }}
    >
      {hidden &&
        Object.entries(hidden).map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
      <div className={cn("flex items-center gap-1", alignClass)}>
        <Input
          name={name}
          defaultValue={defaultValue}
          autoFocus
          aria-label={ariaLabel}
          className={cn("h-7 text-xs", inputClassName)}
          {...inputProps}
        />
        <Button type="submit" size="icon" variant="ghost" aria-label={`Simpan ${ariaLabel}`}>
          <Save className="size-3.5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={() => setEditing(false)}
          aria-label="Batal"
        >
          <X className="size-3.5" />
        </Button>
      </div>
      {error && (
        <p role="alert" className={cn("text-destructive mt-1 text-xs", alignClass)}>
          {error}
        </p>
      )}
    </form>
  );
}

/** Nama tampilan item (semua staf); kosongkan untuk kembali ke nama asli. */
export function InvoiceItemLabelEditor({
  itemId,
  label,
  description,
}: {
  itemId: string;
  label: string | null;
  description: string;
}) {
  return (
    <InlineEditor
      saveAction={renameInvoiceItemAction}
      name="label"
      display={label ?? description}
      defaultValue={label ?? ""}
      hidden={{ item_id: itemId }}
      ariaLabel="nama item"
      inputProps={{ maxLength: 160, placeholder: description }}
      displayClassName="font-medium"
      inputClassName="w-48"
    />
  );
}

/** Harga satuan item (kasir). Jumlah saat ini ikut dikirim. */
export function InvoiceItemPriceEditor({
  itemId,
  unitPrice,
  quantity,
  display,
}: {
  itemId: string;
  unitPrice: number;
  quantity: number;
  display: React.ReactNode;
}) {
  return (
    <InlineEditor
      saveAction={updateInvoiceItemAction}
      name="unit_price"
      display={display}
      defaultValue={unitPrice}
      hidden={{ item_id: itemId, quantity }}
      ariaLabel="harga satuan"
      align="right"
      inputProps={{ type: "number", min: 0, step: 1, inputMode: "numeric" }}
      inputClassName="w-24 text-right tabular-nums"
    />
  );
}

/** Jumlah item (kasir). Item obat terkunci karena stok sudah dipotong. */
export function InvoiceItemQuantityEditor({
  itemId,
  unitPrice,
  quantity,
  stockLocked = false,
}: {
  itemId: string;
  unitPrice: number;
  quantity: number;
  stockLocked?: boolean;
}) {
  if (stockLocked) {
    return (
      <span
        className="text-muted-foreground"
        title="Jumlah item obat terkunci karena stok sudah dipotong. Hapus item untuk mengembalikan stok."
      >
        {quantity}
      </span>
    );
  }

  return (
    <InlineEditor
      saveAction={updateInvoiceItemAction}
      name="quantity"
      display={quantity}
      defaultValue={quantity}
      hidden={{ item_id: itemId, unit_price: unitPrice }}
      ariaLabel="jumlah"
      align="right"
      inputProps={{ type: "number", min: 1, max: 999, step: 1, inputMode: "numeric" }}
      inputClassName="w-16 text-right tabular-nums"
    />
  );
}

/** Hapus item; item obat sekaligus mengembalikan stok. */
export function InvoiceItemRemoveButton({
  itemId,
  stockLocked = false,
}: {
  itemId: string;
  stockLocked?: boolean;
}) {
  const [state, action, pending] = useActionState(removeInvoiceItemAction, INITIAL);

  return (
    <form action={action}>
      <input type="hidden" name="item_id" value={itemId} />
      <Button
        type="submit"
        size="icon"
        variant="ghost"
        disabled={pending}
        aria-label={stockLocked ? "Hapus item dan kembalikan stok" : "Hapus item"}
        title={stockLocked ? "Hapus item dan kembalikan stok" : "Hapus item"}
        className="text-destructive hover:text-destructive"
      >
        <Trash2 className="size-3.5" />
      </Button>
      {state.message && !state.ok && (
        <p role="alert" className="text-destructive text-right text-xs">
          {state.message}
        </p>
      )}
    </form>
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
