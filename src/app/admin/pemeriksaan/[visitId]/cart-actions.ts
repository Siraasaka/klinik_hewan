"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, guardStaff, text, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { deleteCartItem, insertCartItem } from "@/lib/db/cart";
import { getVisit } from "@/lib/db/queue";
import { cartItemSchema } from "@/lib/domain/cart";
import type { StaffRole } from "@/lib/nav";

const CLINICAL: StaffRole[] = ["admin", "vet", "paramedic"];
const CART_STATUSES = ["triaged", "in_exam", "treatment"];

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

  const visit = await getVisit(visitId);
  if (!visit) return fail(path(visitId), { ok: false, message: "Kunjungan tidak ditemukan." });
  if (!CART_STATUSES.includes(visit.status)) {
    return fail(path(visitId), {
      ok: false,
      message: "Keranjang hanya bisa diisi saat pasien diperiksa atau ditangani.",
    });
  }

  try {
    const id = await insertCartItem({
      visit_id: visitId,
      description: parsed.data.description,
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
      after: { visit_id: visitId, ...parsed.data },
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

export async function removeCartItemAction(
  visitId: string,
  itemId: string,
): Promise<void> {
  const g = await guardStaff(CLINICAL, path(visitId));
  if ("error" in g) return;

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
