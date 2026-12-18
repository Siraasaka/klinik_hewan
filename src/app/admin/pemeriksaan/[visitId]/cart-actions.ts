"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, guardStaff, text, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { getActiveInvoiceByVisit } from "@/lib/db/billing";
import { deleteCartItem, insertCartItem, listCartCatalog, listVisitCart, updateCartItem } from "@/lib/db/cart";
import { getVisit } from "@/lib/db/queue";
import { cartItemEditSchema, cartItemSchema, isStockShort } from "@/lib/domain/cart";
import type { StaffRole } from "@/lib/nav";

const CLINICAL: StaffRole[] = ["admin", "vet", "paramedic"];
const CART_STATUSES = ["checked_in", "triaged", "in_exam", "treatment", "awaiting_payment"];

async function cartLockedReason(visitId: string): Promise<string | null> {
  const visit = await getVisit(visitId);
  if (!visit) return "Kunjungan tidak ditemukan.";
  if (!CART_STATUSES.includes(visit.status)) {
    return "Keranjang hanya bisa diisi sebelum kunjungan selesai.";
  }
  const invoice = await getActiveInvoiceByVisit(visitId);
  if (invoice) return "Tagihan kunjungan ini sudah dibuat. Ubah item lewat kasir.";
  return null;
}

function path(visitId: string) {
  return `/admin/pemeriksaan/${visitId}?tab=keranjang`;
}

export async function addCartItemAction(
  visitId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(CLINICAL, path(visitId));
  if ("error" in g) return g.error;

  const gratis = text(formData, "gratis") === "on";
  const parsed = cartItemSchema.safeParse({
    description: text(formData, "description"),
    unit_price: gratis ? "0" : text(formData, "unit_price"),
    quantity: text(formData, "quantity") || "1",
    ref_type: text(formData, "ref_type") || "manual",
    ref_id: text(formData, "ref_id"),
    label: text(formData, "label"),
  });
  if (!parsed.success) {
    return fail(path(visitId), {
      ok: false,
      message: "Periksa item keranjang.",
      errors: fieldErrors(parsed.error),
    });
  }

  const locked = await cartLockedReason(visitId);
  if (locked) return fail(path(visitId), { ok: false, message: locked });

  let description = parsed.data.description;
  if (parsed.data.ref_type !== "manual") {
    const catalog = await listCartCatalog();
    const found = [...catalog.services, ...catalog.drugs, ...catalog.vaccines].find(
      (item) => item.refType === parsed.data.ref_type && item.refId === parsed.data.ref_id,
    );
    if (!found) {
      return fail(path(visitId), {
        ok: false,
        message: "Item katalog tidak ditemukan.",
        errors: { ref_id: ["Item katalog tidak ditemukan."] },
      });
    }
    description = found.name;
    if (found.refType === "drug") {
      const stock = found.stock ?? 0;
      const cart = await listVisitCart(visitId);
      const inCart = cart
        .filter((item) => item.ref_type === "drug" && item.ref_id === found.refId)
        .reduce((sum, item) => sum + item.quantity, 0);
      if (isStockShort(stock, inCart, parsed.data.quantity)) {
        return fail(path(visitId), {
          ok: false,
          message:
            stock === 0
              ? `Stok ${found.name} habis.`
              : `Stok ${found.name} tidak mencukupi. Sisa stok ${stock}, di keranjang ${inCart}, diminta ${parsed.data.quantity}.`,
          errors: { quantity: ["Stok obat tidak mencukupi."] },
        });
      }
    }
    if (found.refType === "drug" && found.price === 0 && !gratis && parsed.data.unit_price === 0) {
      return fail(path(visitId), {
        ok: false,
        message: "Harga jual obat belum diatur di Farmasi. Isi harga manual atau gratiskan.",
        errors: { unit_price: ["Harga jual obat belum diatur."] },
      });
    }
  }

  try {
    const id = await insertCartItem({
      visit_id: visitId,
      description,
      unit_price: parsed.data.unit_price,
      quantity: parsed.data.quantity,
      ref_type: parsed.data.ref_type,
      ref_id: parsed.data.ref_id,
      label: parsed.data.label ?? null,
      created_by: g.staff.id,
    });
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "cart.add",
      entityType: "visit_cart_items",
      entityId: id,
      after: { visit_id: visitId, ...parsed.data, description },
    });
  } catch (error) {
    console.error("[cart.add]", error);
    return fail(path(visitId), {
      ok: false,
      message: "Item gagal ditambahkan. Coba lagi.",
    });
  }

  revalidatePath(path(visitId));
  return { ok: true, message: "Item masuk keranjang." };
}

export async function updateCartItemAction(
  visitId: string,
  itemId: string,
  formData: FormData,
): Promise<void> {
  const g = await guardStaff(CLINICAL, path(visitId));
  if ("error" in g) return;

  const parsed = cartItemEditSchema.safeParse({
    unit_price: text(formData, "unit_price"),
    quantity: text(formData, "quantity"),
  });
  if (!parsed.success) return;
  if (await cartLockedReason(visitId)) return;

  try {
    const updated = await updateCartItem(itemId, visitId, parsed.data);
    if (!updated) return;
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "cart.update",
      entityType: "visit_cart_items",
      entityId: itemId,
      after: { visit_id: visitId, unit_price: updated.unit_price, quantity: updated.quantity },
    });
  } catch (error) {
    console.error("[cart.update]", error);
    return;
  }

  revalidatePath(path(visitId));
}

export async function removeCartItemAction(
  visitId: string,
  itemId: string,
): Promise<void> {
  const g = await guardStaff(CLINICAL, path(visitId));
  if ("error" in g) return;
  if (await cartLockedReason(visitId)) return;

  try {
    const removed = await deleteCartItem(itemId, visitId);
    if (!removed) return;
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "cart.remove",
      entityType: "visit_cart_items",
      entityId: itemId,
      before: removed,
    });
  } catch (error) {
    console.error("[cart.remove]", error);
    return;
  }

  revalidatePath(path(visitId));
}
