"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, fieldErrors, type FormState, guardStaff, text } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import {
  createInvoiceFromVisit,
  createManualInvoice,
  getInvoiceItem,
  getInvoiceSummary,
  insertInvoiceItem,
  listInvoiceItems,
  recordInvoicePayment,
  removeInvoiceItem,
  renameInvoiceItem,
  sellDrugForInvoice,
  updateInvoiceItem,
  voidInvoice,
} from "@/lib/db/billing";
import { getVisit, updateVisit } from "@/lib/db/queue";
import { idSchema } from "@/lib/domain/patient";
import { assertTransition, type VisitStatus } from "@/lib/domain/visit-status";
import {
  assertInvoiceEditable,
  assertInvoicePayable,
  assertPaymentAmount,
  BillingError,
  drugSaleSchema,
  invoiceItemLabelSchema,
  invoiceItemSchema,
  invoiceItemUpdateSchema,
  paymentSchema,
} from "@/lib/domain/billing";

const PATH = "/admin/kasir";

/** Peran kasir — sejalan dengan policy RLS invoices/payments. */
const CASHIER_ROLES = ["admin", "receptionist"] as const;

/** Semua staf aktif boleh mengganti nama tampilan item invoice. */
const STAFF_ROLES = ["admin", "receptionist", "vet", "paramedic"] as const;

function revalidateInvoice(invoiceId: string): void {
  revalidatePath(PATH);
  revalidatePath(`${PATH}/${invoiceId}`);
  revalidatePath(`${PATH}/${invoiceId}/struk`);
  revalidatePath("/admin/antrean");
}

function billingMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  if (
    /invoice|tagihan|kunjungan|hewan|klien|diarsipkan|harga|pembayaran|nominal|metode|item|obat|stok|jumlah|lunas|void|dibatalkan/i.test(
      message,
    )
  ) {
    return message;
  }
  return fallback;
}

/** Tutup kunjungan yang sudah lunas: paid → completed. */
export async function completeVisitAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...CASHIER_ROLES], PATH);
  if ("error" in g) return g.error;

  const invoiceId = text(formData, "invoice_id");
  if (!idSchema.safeParse(invoiceId).success) {
    return fail(PATH, { ok: false, message: "Invoice tidak valid." });
  }

  const invoice = await getInvoiceSummary(invoiceId);
  if (!invoice) return fail(PATH, { ok: false, message: "Invoice tidak ditemukan." });
  if (!invoice.visit_id || invoice.status !== "paid") {
    return fail(PATH, { ok: false, message: "Invoice belum lunas atau tidak terhubung ke kunjungan." });
  }

  const visit = await getVisit(invoice.visit_id);
  if (!visit) return fail(PATH, { ok: false, message: "Kunjungan tidak ditemukan." });

  try {
    assertTransition(visit.status as VisitStatus, "completed");
  } catch {
    return fail(PATH, {
      ok: false,
      message: `Kunjungan berstatus ${visit.status}, bukan paid.`,
    });
  }

  try {
    await updateVisit(visit.id, { status: "completed" });
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "visit.transition",
      entityType: "visits",
      entityId: visit.id,
      before: { status: visit.status },
      after: { status: "completed", invoice_id: invoiceId },
    });
    revalidateInvoice(invoiceId);
    return { ok: true, message: "Kunjungan ditandai selesai." };
  } catch (error) {
    console.error("[visit.complete]", error);
    return fail(PATH, { ok: false, message: "Gagal menutup kunjungan. Coba lagi." });
  }
}

/** Buat invoice dari kunjungan, lalu buka halaman rinciannya. */
export async function createInvoiceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...CASHIER_ROLES], PATH);
  if ("error" in g) return g.error;

  const visitId = text(formData, "visit_id");
  if (!idSchema.safeParse(visitId).success) {
    return fail(PATH, { ok: false, message: "Kunjungan tidak valid." });
  }

  let created;
  try {
    created = await createInvoiceFromVisit(visitId);
  } catch (error) {
    console.error("[invoice.create]", error);
    return fail(PATH, {
      ok: false,
      message: billingMessage(error, "Gagal membuat invoice. Coba lagi."),
    });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "invoice.create",
    entityType: "invoices",
    entityId: created.invoice_id,
    after: {
      visit_id: visitId,
      number: created.number,
      item_count: created.item_count,
      subtotal: created.subtotal,
      total: created.total,
    },
  });

  revalidateInvoice(created.invoice_id);
  redirect(`${PATH}/${created.invoice_id}`);
}

/** Buat invoice manual tanpa kunjungan, lalu buka halaman rinciannya. */
export async function createManualInvoiceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...CASHIER_ROLES], PATH);
  if ("error" in g) return g.error;

  const petId = text(formData, "pet_id");
  if (!idSchema.safeParse(petId).success) {
    return fail(PATH, { ok: false, message: "Hewan tidak valid." });
  }

  let created;
  try {
    created = await createManualInvoice(petId);
  } catch (error) {
    console.error("[invoice.create_manual]", error);
    return fail(PATH, {
      ok: false,
      message: billingMessage(error, "Gagal membuat invoice manual. Coba lagi."),
    });
  }

  revalidateInvoice(created.invoice_id);
  redirect(`${PATH}/${created.invoice_id}`);
}

/** Catat pembayaran (tunai/transfer/QRIS) dan sinkronkan status invoice. */
export async function recordPaymentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...CASHIER_ROLES], PATH);
  if ("error" in g) return g.error;

  const invoiceId = text(formData, "invoice_id");
  if (!idSchema.safeParse(invoiceId).success) {
    return fail(PATH, { ok: false, message: "Invoice tidak valid." });
  }

  const parsed = paymentSchema.safeParse({
    amount: text(formData, "amount"),
    method: text(formData, "method"),
    notes: text(formData, "notes"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali data pembayaran.",
      errors: fieldErrors(parsed.error),
    });
  }

  const invoice = await getInvoiceSummary(invoiceId);
  if (!invoice) return fail(PATH, { ok: false, message: "Invoice tidak ditemukan." });

  // Kunci dibuat sekali per render halaman, bukan per submit: klik ganda pada
  // pembayaran sebagian tidak boleh menghasilkan dua baris payments.
  const idempotencyKey =
    text(formData, "idempotency_key").trim() || `pay-${invoiceId}-${crypto.randomUUID()}`;

  let remaining: number;
  try {
    remaining = assertInvoicePayable({
      status: invoice.status,
      total: invoice.total,
      paid_amount: invoice.paid_amount,
    });
    assertPaymentAmount(parsed.data.amount, remaining);
  } catch (error) {
    if (error instanceof BillingError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  try {
    const result = await recordInvoicePayment({
      invoice_id: invoiceId,
      amount: parsed.data.amount,
      method: parsed.data.method,
      notes: parsed.data.notes ?? null,
      idempotency_key: idempotencyKey,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "payment.create",
      entityType: "payments",
      entityId: result.payment_id,
      after: {
        invoice_id: invoiceId,
        amount: parsed.data.amount,
        method: parsed.data.method,
        status: result.status,
        paid_amount: result.paid_amount,
        total: result.total,
        visit_marked_paid: result.visit_marked_paid,
      },
    });

    revalidateInvoice(invoiceId);
    return {
      ok: true,
      message:
        result.status === "paid"
          ? "Pembayaran dicatat. Invoice lunas."
          : "Pembayaran sebagian dicatat.",
    };
  } catch (error) {
    console.error("[payment.create]", error);
    return fail(PATH, {
      ok: false,
      message: billingMessage(error, "Gagal mencatat pembayaran. Coba lagi."),
    });
  }
}

/** Tambah item manual (mis. tindakan yang belum punya tarif). */
export async function addInvoiceItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...CASHIER_ROLES], PATH);
  if ("error" in g) return g.error;

  const invoiceId = text(formData, "invoice_id");
  if (!idSchema.safeParse(invoiceId).success) {
    return fail(PATH, { ok: false, message: "Invoice tidak valid." });
  }

  const parsed = invoiceItemSchema.safeParse({
    description: text(formData, "description"),
    unit_price: text(formData, "unit_price"),
    quantity: text(formData, "quantity"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali item invoice.",
      errors: fieldErrors(parsed.error),
    });
  }

  const invoice = await getInvoiceSummary(invoiceId);
  if (!invoice) return fail(PATH, { ok: false, message: "Invoice tidak ditemukan." });

  try {
    assertInvoiceEditable({
      status: invoice.status,
      total: invoice.total,
      paid_amount: invoice.paid_amount,
    });
  } catch (error) {
    if (error instanceof BillingError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  try {
    const items = await listInvoiceItems(invoiceId);
    const nextSort = items.reduce((max, item) => Math.max(max, item.sort_order), 0) + 1;
    const itemId = await insertInvoiceItem({
      invoice_id: invoiceId,
      description: parsed.data.description,
      unit_price: parsed.data.unit_price,
      quantity: parsed.data.quantity,
      sort_order: nextSort,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "invoice.item_add",
      entityType: "invoice_items",
      entityId: itemId,
      after: { invoice_id: invoiceId, ...parsed.data },
    });

    revalidateInvoice(invoiceId);
    return { ok: true, message: "Item invoice ditambahkan." };
  } catch (error) {
    console.error("[invoice.item_add]", error);
    return fail(PATH, {
      ok: false,
      message: billingMessage(error, "Gagal menambah item invoice. Coba lagi."),
    });
  }
}

/** Jual obat dari invoice; RPC memotong stok FEFO dan menulis audit. */
export async function sellDrugAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...CASHIER_ROLES], PATH);
  if ("error" in g) return g.error;

  const invoiceId = text(formData, "invoice_id");
  if (!idSchema.safeParse(invoiceId).success) {
    return fail(PATH, { ok: false, message: "Invoice tidak valid." });
  }

  const parsed = drugSaleSchema.safeParse({
    drug_id: text(formData, "drug_id"),
    unit_price: text(formData, "unit_price"),
    quantity: text(formData, "quantity"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali data obat.",
      errors: fieldErrors(parsed.error),
    });
  }

  const invoice = await getInvoiceSummary(invoiceId);
  if (!invoice) return fail(PATH, { ok: false, message: "Invoice tidak ditemukan." });

  try {
    assertInvoiceEditable({
      status: invoice.status,
      total: invoice.total,
      paid_amount: invoice.paid_amount,
    });
  } catch (error) {
    if (error instanceof BillingError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  try {
    await sellDrugForInvoice({
      invoice_id: invoiceId,
      drug_id: parsed.data.drug_id,
      quantity: parsed.data.quantity,
      unit_price: parsed.data.unit_price,
    });

    revalidateInvoice(invoiceId);
    return { ok: true, message: "Obat ditambahkan dan stok dipotong." };
  } catch (error) {
    console.error("[invoice.drug_sale]", error);
    return fail(PATH, {
      ok: false,
      message: billingMessage(error, "Gagal menjual obat. Coba lagi."),
    });
  }
}

/** Ubah harga/jumlah item sebelum pembayaran. */
export async function updateInvoiceItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...CASHIER_ROLES], PATH);
  if ("error" in g) return g.error;

  const itemId = text(formData, "item_id");
  if (!idSchema.safeParse(itemId).success) {
    return fail(PATH, { ok: false, message: "Item invoice tidak valid." });
  }

  const parsed = invoiceItemUpdateSchema.safeParse({
    unit_price: text(formData, "unit_price"),
    quantity: text(formData, "quantity"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali harga dan jumlah item.",
      errors: fieldErrors(parsed.error),
    });
  }

  const item = await getInvoiceItem(itemId);
  if (!item) return fail(PATH, { ok: false, message: "Item invoice tidak ditemukan." });

  if (item.ref_type === "drug" && parsed.data.quantity !== item.quantity) {
    return fail(PATH, {
      ok: false,
      message: "Jumlah item obat terkunci karena stok sudah dipotong. Hapus item untuk mengembalikan stok, lalu tambah ulang.",
    });
  }

  const invoice = await getInvoiceSummary(item.invoice_id);
  if (!invoice) return fail(PATH, { ok: false, message: "Invoice tidak ditemukan." });

  try {
    assertInvoiceEditable({
      status: invoice.status,
      total: invoice.total,
      paid_amount: invoice.paid_amount,
    });
  } catch (error) {
    if (error instanceof BillingError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  try {
    await updateInvoiceItem(itemId, parsed.data);

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "invoice.item_update",
      entityType: "invoice_items",
      entityId: itemId,
      before: { unit_price: item.unit_price, quantity: item.quantity },
      after: { invoice_id: item.invoice_id, ...parsed.data },
    });

    revalidateInvoice(item.invoice_id);
    return { ok: true, message: "Item invoice diperbarui." };
  } catch (error) {
    console.error("[invoice.item_update]", error);
    return fail(PATH, {
      ok: false,
      message: billingMessage(error, "Gagal memperbarui item invoice. Coba lagi."),
    });
  }
}

/** Ganti nama tampilan item invoice — semua staf, sebelum pembayaran pertama. */
export async function renameInvoiceItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...STAFF_ROLES], PATH);
  if ("error" in g) return g.error;

  const itemId = text(formData, "item_id");
  if (!idSchema.safeParse(itemId).success) {
    return fail(PATH, { ok: false, message: "Item invoice tidak valid." });
  }

  const parsed = invoiceItemLabelSchema.safeParse({ label: text(formData, "label") });
  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa nama tampilan item.",
      errors: fieldErrors(parsed.error),
    });
  }

  const item = await getInvoiceItem(itemId);
  if (!item) return fail(PATH, { ok: false, message: "Item invoice tidak ditemukan." });

  const invoice = await getInvoiceSummary(item.invoice_id);
  if (!invoice) return fail(PATH, { ok: false, message: "Invoice tidak ditemukan." });

  try {
    assertInvoiceEditable({
      status: invoice.status,
      total: invoice.total,
      paid_amount: invoice.paid_amount,
    });
  } catch (error) {
    if (error instanceof BillingError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  try {
    // RPC menulis audit_logs atomik bersama perubahan label.
    await renameInvoiceItem(itemId, parsed.data.label);

    revalidateInvoice(item.invoice_id);
    return {
      ok: true,
      message: parsed.data.label
        ? "Nama item diperbarui."
        : "Nama item dikembalikan ke nama asli.",
    };
  } catch (error) {
    console.error("[invoice.item_relabel]", error);
    return fail(PATH, {
      ok: false,
      message: billingMessage(error, "Gagal memperbarui nama item. Coba lagi."),
    });
  }
}

/** Hapus item sebelum pembayaran. */
export async function removeInvoiceItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...CASHIER_ROLES], PATH);
  if ("error" in g) return g.error;

  const itemId = text(formData, "item_id");
  if (!idSchema.safeParse(itemId).success) {
    return fail(PATH, { ok: false, message: "Item invoice tidak valid." });
  }

  try {
    // RPC menghapus item, mengembalikan stok obat, dan menulis audit.
    const invoiceId = await removeInvoiceItem(itemId);
    revalidateInvoice(invoiceId);
    return { ok: true, message: "Item invoice dihapus." };
  } catch (error) {
    console.error("[invoice.item_remove]", error);
    return fail(PATH, {
      ok: false,
      message: billingMessage(error, "Gagal menghapus item invoice. Coba lagi."),
    });
  }
}

/** Batalkan invoice yang belum menerima pembayaran (owner/admin). */
export async function voidInvoiceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["admin"], PATH);
  if ("error" in g) return g.error;

  const invoiceId = text(formData, "invoice_id");
  if (!idSchema.safeParse(invoiceId).success) {
    return fail(PATH, { ok: false, message: "Invoice tidak valid." });
  }

  const invoice = await getInvoiceSummary(invoiceId);
  if (!invoice) return fail(PATH, { ok: false, message: "Invoice tidak ditemukan." });
  if (invoice.paid_amount > 0) {
    return fail(PATH, {
      ok: false,
      message: "Invoice sudah menerima pembayaran dan tidak bisa dibatalkan.",
    });
  }

  const items = await listInvoiceItems(invoiceId);
  if (items.some((item) => item.ref_type === "drug")) {
    return fail(PATH, {
      ok: false,
      message: "Invoice berisi item obat. Hapus item obat dulu agar stok dikembalikan, lalu batalkan invoice.",
    });
  }

  try {
    const changed = await voidInvoice(invoiceId);
    if (!changed) return fail(PATH, { ok: false, message: "Invoice sudah dibatalkan." });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "invoice.void",
      entityType: "invoices",
      entityId: invoiceId,
      before: { status: invoice.status, total: invoice.total },
      after: { status: "void" },
    });

    revalidateInvoice(invoiceId);
    return { ok: true, message: "Invoice dibatalkan." };
  } catch (error) {
    console.error("[invoice.void]", error);
    return fail(PATH, { ok: false, message: "Gagal membatalkan invoice. Coba lagi." });
  }
}
