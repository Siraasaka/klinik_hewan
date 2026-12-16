"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/action";
import type { CartCatalog, CartCatalogItem, CartItemRow } from "@/lib/db/cart";
import { formatRupiah } from "@/lib/domain/money";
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
  invoiceExists,
}: {
  visitId: string;
  items: CartItemRow[];
  catalog: CartCatalog;
  canEdit: boolean;
  invoiceExists: boolean;
}) {
  const [state, formAction, pending] = useActionState(addCartItemAction.bind(null, visitId), INITIAL);
  const [selection, setSelection] = useState("");
  const [description, setDescription] = useState("");
  const [label, setLabel] = useState("");
  const [price, setPrice] = useState("");
  const [gratis, setGratis] = useState(false);

  const chosen = GROUPS.flatMap((group) => group.items(catalog)).find((item) => item.key === selection);
  const total = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);

  const [prevState, setPrevState] = useState(state);
  if (state !== prevState) {
    setPrevState(state);
    if (state.ok) {
      setSelection("");
      setDescription("");
      setLabel("");
      setPrice("");
      setGratis(false);
    }
  }

  function pick(key: string) {
    setSelection(key);
    const item = GROUPS.flatMap((group) => group.items(catalog)).find((entry) => entry.key === key);
    if (item) {
      setDescription(item.name);
      setPrice(String(item.price));
      setGratis(item.price === 0);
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
                    {item.label && <p className="text-muted-foreground truncate text-xs">{item.description}</p>}
                    <p className="text-muted-foreground text-xs">
                      {item.quantity} × {formatRupiah(item.unit_price)}
                    </p>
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

      {invoiceExists ? (
        <p className="text-muted-foreground text-sm">
          Invoice kunjungan ini sudah dibuat kasir. Tambahan item dilakukan dari halaman kasir.
        </p>
      ) : canEdit ? (
        <form action={formAction} className="bg-card space-y-3 rounded-2xl border p-4">
          <h3 className="font-heading text-sm font-semibold">Tambah item</h3>

          <div className="space-y-1">
            <Label htmlFor="cart_catalog">Dari katalog</Label>
            <select
              id="cart_catalog"
              value={selection}
              onChange={(event) => pick(event.currentTarget.value)}
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
            >
              <option value="">— Pilih atau ketik manual di bawah —</option>
              {GROUPS.map((group) => {
                const groupItems = group.items(catalog);
                if (groupItems.length === 0) return null;
                return (
                  <optgroup key={group.label} label={group.label}>
                    {groupItems.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </div>

          <input type="hidden" name="ref_type" value={chosen?.refType ?? "manual"} />
          <input type="hidden" name="ref_id" value={chosen?.refId ?? ""} />

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="cart_description">Nama item</Label>
              <Input
                id="cart_description"
                name="description"
                maxLength={160}
                required
                placeholder="Cek darah, obat cacing, …"
                value={description}
                onChange={(event) => setDescription(event.currentTarget.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="cart_label">Nama tampilan invoice (opsional)</Label>
              <Input
                id="cart_label"
                name="label"
                maxLength={160}
                placeholder="Nama di struk, mis. 'Cek darah lengkap'"
                value={label}
                onChange={(event) => setLabel(event.currentTarget.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cart_quantity">Jumlah</Label>
              <Input
                id="cart_quantity"
                name="quantity"
                type="number"
                min={1}
                max={999}
                defaultValue={1}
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

          {state.message && (
            <p role="alert" className={state.ok ? "text-muted-foreground text-sm" : "text-destructive text-sm"}>
              {state.message}
            </p>
          )}

          <Button type="submit" disabled={pending}>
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
