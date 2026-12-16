import { z } from "zod";
import { invoiceItemSchema } from "./billing";

/**
 * Keranjang pasien: item yang ditagihkan saat kasir membuat invoice.
 * Harga integer rupiah; "gratiskan" = `unit_price` 0. Tidak ada perubahan stok
 * di sini — obat tetap lewat resep + dispense.
 */

export const CART_REF_TYPES = [
  "service",
  "treatment",
  "drug",
  "vaccine",
  "product",
  "manual",
] as const;
export type CartRefType = (typeof CART_REF_TYPES)[number];

export const cartItemSchema = invoiceItemSchema.extend({
  ref_type: z.enum(CART_REF_TYPES, { message: "Jenis item tidak valid" }),
  ref_id: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || z.uuid().safeParse(value).success, "Item katalog tidak valid"),
});

export type CartItemInput = z.output<typeof cartItemSchema>;
