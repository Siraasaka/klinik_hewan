"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/action";
import type { CartCatalog, CartCatalogItem, CartItemRow } from "@/lib/db/cart";
import { isStockShort } from "@/lib/domain/cart";
import { formatRupiah } from "@/lib/domain/money";
import { createInvoiceAction } from "../../kasir/actions";
import { addCartItemAction, removeCartItemAction, updateCartItemAction } from "./cart-actions";

const INITIAL: FormState = { ok: false };

const GROUPS: Array<{ label: string; items: (catalog: CartCatalog) => CartCatalogItem[] }> = [
  { label: "Layanan & tindakan", items: (catalog) => catalog.services },
  { label: "Obat", items: (catalog) => catalog.drugs },
  { label: "Vaksin", items: (catalog) => catalog.vaccines },
];

export function VisitCart({
  visitId,
  items,
  catalog,
  canEdit,
  invoiceId,
  canInvoice,
}: {
  visitId: string;
  items: CartItemRow[];
  catalog: CartCatalog;
  canEdit: boolean;
  invoiceId: string | null;
  canInvoice: boolean;
}) {
  const [state, formAction, pending] = useActionState(addCartItemAction.bind(null, visitId), INITIAL);
  const [invoiceState, invoiceAction, invoicePending] = useActionState(createInvoiceAction, INITIAL);
  const [selection, setSelection] = useState("");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState("");
  const [gratis, setGratis] = useState(false);

  const allCatalog = GROUPS.flatMap((group) => group.items(catalog));
  const chosen = allCatalog.find((item) => item.key === selection);
  const total = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);

  const cartQtyByDrug = new Map<string, number>();
  for (const item of items) {
    if (item.ref_type === "drug" && item.ref_id) {
      cartQtyByDrug.set(item.ref_id, (cartQtyByDrug.get(item.ref_id) ?? 0) + item.quantity);
    }
  }
  const drugById = new Map(catalog.drugs.map((drug) => [drug.refId, drug]));
  const requestedQty = Number.parseInt(quantity, 10) || 0;
  const chosenStock = chosen?.refType === "drug" ? (chosen.stock ?? 0) : null;
  const chosenInCart = chosen?.refType === "drug" ? (cartQtyByDrug.get(chosen.refId) ?? 0) : 0;
  const stockInsufficient =
    chosenStock !== null && isStockShort(chosenStock, chosenInCart, requestedQty);

  const [prevState, setPrevState] = useState(state);
  if (state !== prevState) {
    setPrevState(state);
    if (state.ok) {
      setSelection("");
      setDescription("");
      setQuantity("1");
      setPrice("");
      setGratis(false);
    }
  }

  function typeName(value: string) {
    setDescription(value);
    const item = allCatalog.find((entry) => entry.name === value);
    if (item) {
      setSelection(item.key);
      setPrice(String(item.price));
      setGratis(item.price === 0);
    } else {
      setSelection("");
      setPrice("");
      setGratis(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="bg-card rounded-2xl border">
        <header className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-heading text-base font-semibold">Keranjang</h2>
          <p className="text-muted-foreground text-sm">{formatRupiah(total)}</p>
        </header>
        {items.length === 0 ? (
          <p className="text-muted-foreground px-4 py-6 text-sm">Keranjang masih kosong.</p>
        ) : (
          <ul className="divide-y">
            {items.map((item) => (
              <li key={item.id} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {item.label ?? item.description}
                      {item.unit_price === 0 && (
                        <span className="bg-muted ml-2 rounded-full px-2 py-0.5 text-xs font-semibold">Gratis</span>
                      )}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {item.quantity} × {formatRupiah(item.unit_price)}
                    </p>
                    {item.ref_type === "drug" && item.ref_id && (
                      cartQtyByDrug.get(item.ref_id) !== undefined &&
                      isStockShort(drugById.get(item.ref_id)?.stock ?? 0, cartQtyByDrug.get(item.ref_id) ?? 0, 0) && (
                        <p className="text-destructive flex items-center gap-1 text-xs">
                          <AlertTriangle className="size-3.5 shrink-0" />
                          Stok kurang dari jumlah di keranjang (stok {drugById.get(item.ref_id)?.stock ?? 0}).
                        </p>
                      )
                    )}
                  </div>
                  <p className="text-sm font-medium tabular-nums">
                    {formatRupiah(item.unit_price * item.quantity)}
                  </p>
                  {canEdit && (
                    <form action={removeCartItemAction.bind(null, visitId, item.id)}>
                      <Button type="submit" size="icon" variant="ghost" aria-label={`Hapus ${item.description}`}>
                        <Trash2 className="size-4" />
                      </Button>
                    </form>
                  )}
                </div>
                {canEdit && (
                  <form
                    action={updateCartItemAction.bind(null, visitId, item.id)}
                    className="mt-2 flex flex-wrap items-end gap-2"
                  >
                    <div className="space-y-1">
                      <Label htmlFor={`cart-qty-${item.id}`}>Jumlah</Label>
                      <Input
                        id={`cart-qty-${item.id}`}
                        name="quantity"
                        type="number"
                        min={1}
                        max={999}
                        defaultValue={item.quantity}
                        className="w-20 tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`cart-price-${item.id}`}>Harga (Rp)</Label>
                      <Input
                        id={`cart-price-${item.id}`}
                        name="unit_price"
                        type="number"
                        min={0}
                        step={1}
                        defaultValue={item.unit_price}
                        className="w-32 tabular-nums"
                      />
                    </div>
                    <Button type="submit" size="sm" variant="outline">
                      Ubah
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {invoiceId ? (
        <div className="space-y-2">
          <Button asChild className="w-full sm:w-auto">
            <Link href={`/admin/kasir/${invoiceId}`}>Lihat invoice</Link>
          </Button>
        </div>
      ) : canInvoice ? (
        <form action={invoiceAction} className="space-y-2">
          <input type="hidden" name="visit_id" value={visitId} />
          <Button type="submit" disabled={invoicePending} className="w-full sm:w-auto">
            {invoicePending ? "Membuat…" : "Buat invoice"}
          </Button>
          {invoiceState.message && !invoiceState.ok && (
            <p role="alert" className="text-destructive text-sm">
              {invoiceState.message}
            </p>
          )}
        </form>
      ) : null}

      {invoiceId ? (
        <p className="text-muted-foreground text-sm">
          Invoice kunjungan ini sudah dibuat. Tambahan item dilakukan dari halaman kasir.
        </p>
      ) : canEdit ? (
        <form action={formAction} className="bg-card space-y-3 rounded-2xl border p-4">
          <h3 className="font-heading text-sm font-semibold">Tambah item</h3>

          <input type="hidden" name="ref_type" value={chosen?.refType ?? "manual"} />
          <input type="hidden" name="ref_id" value={chosen?.refId ?? ""} />

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="cart_description">Nama item (tampil di invoice)</Label>
              <Input
                id="cart_description"
                name="description"
                maxLength={160}
                required
                list="cart-catalog-list"
                autoComplete="off"
                placeholder="Cek darah, obat cacing, …"
                value={description}
                onChange={(event) => typeName(event.currentTarget.value)}
              />
              <datalist id="cart-catalog-list">
                {GROUPS.map((group) =>
                  group.items(catalog).map((item) => (
                    <option
                      key={item.key}
                      value={item.name}
                      label={`${group.label} · ${formatRupiah(item.price)}${item.refType === "drug" ? ` · Stok ${item.stock ?? 0}` : ""}`}
                    />
                  )),
                )}
              </datalist>
            </div>
            <div className="space-y-1">
              <Label htmlFor="cart_quantity">Jumlah</Label>
              <Input
                id="cart_quantity"
                name="quantity"
                type="number"
                min={1}
                max={999}
                value={quantity}
                onChange={(event) => setQuantity(event.currentTarget.value)}
                className="tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cart_price">Harga (Rp)</Label>
              <Input
                id="cart_price"
                name="unit_price"
                type="number"
                min={0}
                step={1}
                className="tabular-nums"
                value={gratis ? "0" : price}
                disabled={gratis}
                onChange={(event) => setPrice(event.currentTarget.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="gratis"
              checked={gratis}
              onChange={(event) => setGratis(event.currentTarget.checked)}
              className="size-4"
            />
            Gratiskan (Rp 0)
          </label>

          {stockInsufficient && chosen && (
            <p role="alert" className="text-destructive flex items-center gap-1.5 text-sm">
              <AlertTriangle className="size-4 shrink-0" />
              {chosenStock === 0
                ? `Stok ${chosen.name} habis.`
                : `Stok ${chosen.name} tidak mencukupi (stok ${chosenStock}, di keranjang ${chosenInCart}).`}
            </p>
          )}

          {state.message && (
            <p role="alert" className={state.ok ? "text-muted-foreground text-sm" : "text-destructive text-sm"}>
              {state.message}
            </p>
          )}

          <Button type="submit" disabled={pending || stockInsufficient}>
            {pending ? "Menyimpan…" : "Tambahkan"}
          </Button>
        </form>
      ) : (
        <p className="text-muted-foreground text-sm">
          Hanya admin, dokter, atau paramedis yang bisa mengubah keranjang.
        </p>
      )}
    </div>
  );
}
