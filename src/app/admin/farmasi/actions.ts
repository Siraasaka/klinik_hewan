"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, type FormState, guardStaff, text } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import {
  adjustBatchStock,
  getBatchSummary,
  getDrugMinStock,
  getDrugSellPrice,
  receiveDrugBatch,
  updateDrugMinStock,
  updateDrugSellPrice,
} from "@/lib/db/inventory";
import {
  adjustStockSchema,
  expiryLevel,
  InventoryError,
  minStockSchema,
  receiveStockSchema,
  sellPriceSchema,
  remainingAfterAdjustment,
} from "@/lib/domain/inventory";
import { todayWib } from "@/lib/domain/scheduling";
import type { StaffRole } from "@/lib/nav";

const PATH = "/admin/farmasi";

const PHARMACY_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];

function inventoryMessage(error: unknown, fallback: string): string {
  if (error instanceof InventoryError) return error.message;
  const message = error instanceof Error ? error.message : "";
  if (
    /stok|batch|obat|jumlah|harga|kedaluwarsa|alasan|penyesuaian|penerimaan|peran|farmasi/i.test(
      message,
    )
  ) {
    return message;
  }
  return fallback;
}

export async function receiveStockAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...PHARMACY_ROLES], PATH);
  if ("error" in g) return g.error;

  const parsed = receiveStockSchema.safeParse({
    drug_id: text(formData, "drug_id"),
    batch_number: text(formData, "batch_number"),
    expiry_date: text(formData, "expiry_date"),
    quantity: text(formData, "quantity"),
    unit_cost: text(formData, "unit_cost"),
    supplier: text(formData, "supplier"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali data penerimaan stok.",
      errors: fieldErrors(parsed.error),
    });
  }

  if (expiryLevel(parsed.data.expiry_date, todayWib()) === "expired") {
    return fail(PATH, {
      ok: false,
      message: "Tanggal kedaluwarsa sudah lewat. Periksa kembali.",
      errors: { expiry_date: ["Tanggal kedaluwarsa sudah lewat."] },
    });
  }

  try {
    const result = await receiveDrugBatch(parsed.data);

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "stock.receive",
      entityType: "drug_batches",
      entityId: result.batch_id,
      after: {
        drug_id: parsed.data.drug_id,
        batch_number: parsed.data.batch_number,
        expiry_date: parsed.data.expiry_date,
        quantity: parsed.data.quantity,
        unit_cost: parsed.data.unit_cost,
        supplier: parsed.data.supplier,
      },
    });

    revalidatePath(PATH);
    revalidatePath("/admin/pemeriksaan", "layout");
    return {
      ok: true,
      message: `Stok diterima: ${parsed.data.quantity} unit masuk ke batch baru.`,
    };
  } catch (error) {
    console.error("[stock.receive]", error);
    return fail(PATH, {
      ok: false,
      message: inventoryMessage(error, "Gagal menerima stok. Coba lagi."),
    });
  }
}

export async function adjustStockAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...PHARMACY_ROLES], PATH);
  if ("error" in g) return g.error;

  const parsed = adjustStockSchema.safeParse({
    batch_id: text(formData, "batch_id"),
    quantity: text(formData, "quantity"),
    direction: text(formData, "direction"),
    reason: text(formData, "reason"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali data penyesuaian stok.",
      errors: fieldErrors(parsed.error),
    });
  }

  let batch;
  try {
    batch = await getBatchSummary(parsed.data.batch_id);
  } catch (error) {
    console.error("[stock.adjust.batch]", error);
    return fail(PATH, { ok: false, message: "Gagal memuat batch. Coba lagi." });
  }

  if (!batch) {
    return fail(PATH, { ok: false, message: "Batch tidak ditemukan." });
  }

  try {
    remainingAfterAdjustment(batch.remaining, parsed.data.quantity, parsed.data.direction);
  } catch (error) {
    return fail(PATH, { ok: false, message: inventoryMessage(error, "Jumlah tidak valid.") });
  }

  try {
    const result = await adjustBatchStock(parsed.data);

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "stock.adjust",
      entityType: "drug_batches",
      entityId: batch.batch_id,
      before: { remaining: batch.remaining },
      after: {
        drug_id: batch.drug_id,
        batch_number: batch.batch_number,
        movement_id: result.movement_id,
        quantity: parsed.data.quantity,
        direction: parsed.data.direction,
        reason: parsed.data.reason,
        remaining: result.remaining,
      },
    });

    revalidatePath(PATH);
    revalidatePath("/admin/pemeriksaan", "layout");
    return {
      ok: true,
      message: `Penyesuaian dicatat. Sisa batch kini ${result.remaining} unit.`,
    };
  } catch (error) {
    console.error("[stock.adjust]", error);
    return fail(PATH, {
      ok: false,
      message: inventoryMessage(error, "Gagal menyesuaikan stok. Coba lagi."),
    });
  }
}

export async function updateMinStockAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...PHARMACY_ROLES], PATH);
  if ("error" in g) return g.error;

  const parsed = minStockSchema.safeParse({
    drug_id: text(formData, "drug_id"),
    min_stock: text(formData, "min_stock"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali batas minimum stok.",
      errors: fieldErrors(parsed.error),
    });
  }

  let before: number | null;
  try {
    before = await getDrugMinStock(parsed.data.drug_id);
  } catch (error) {
    console.error("[drug.min_stock.before]", error);
    return fail(PATH, { ok: false, message: "Gagal memuat data obat. Coba lagi." });
  }

  if (before === null) {
    return fail(PATH, { ok: false, message: "Obat tidak ditemukan." });
  }

  try {
    await updateDrugMinStock(parsed.data);

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "drug.min_stock",
      entityType: "drugs",
      entityId: parsed.data.drug_id,
      before: { min_stock: before },
      after: { min_stock: parsed.data.min_stock },
    });

    revalidatePath(PATH);
    return { ok: true, message: "Batas minimum stok disimpan." };
  } catch (error) {
    console.error("[drug.min_stock]", error);
    return fail(PATH, {
      ok: false,
      message: inventoryMessage(error, "Gagal menyimpan batas minimum. Coba lagi."),
    });
  }
}

export async function updateSellPriceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...PHARMACY_ROLES], PATH);
  if ("error" in g) return g.error;

  const parsed = sellPriceSchema.safeParse({
    drug_id: text(formData, "drug_id"),
    sell_price: text(formData, "sell_price"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali harga jual obat.",
      errors: fieldErrors(parsed.error),
    });
  }

  let before: { sell_price: number | null } | null;
  try {
    before = await getDrugSellPrice(parsed.data.drug_id);
  } catch (error) {
    console.error("[drug.sell_price.before]", error);
    return fail(PATH, { ok: false, message: "Gagal memuat data obat. Coba lagi." });
  }

  if (!before) {
    return fail(PATH, { ok: false, message: "Obat tidak ditemukan." });
  }

  try {
    await updateDrugSellPrice(parsed.data);

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "drug.sell_price",
      entityType: "drugs",
      entityId: parsed.data.drug_id,
      before: { sell_price: before.sell_price },
      after: { sell_price: parsed.data.sell_price },
    });

    revalidatePath(PATH);
    return { ok: true, message: "Harga jual disimpan." };
  } catch (error) {
    console.error("[drug.sell_price]", error);
    return fail(PATH, {
      ok: false,
      message: inventoryMessage(error, "Gagal menyimpan harga jual. Coba lagi."),
    });
  }
}
