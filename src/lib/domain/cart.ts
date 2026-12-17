import { z } from "zod";
import { invoiceItemSchema, invoiceItemUpdateSchema } from "./billing";


export const CART_REF_TYPES = [
  "service",
  "treatment",
  "drug",
  "vaccine",
  "product",
  "manual",
] as const;
export type CartRefType = (typeof CART_REF_TYPES)[number];

export function isStockShort(stock: number, inCart: number, requested: number): boolean {
  return stock < inCart + requested;
}

export const cartItemSchema = invoiceItemSchema.extend({
  ref_type: z.enum(CART_REF_TYPES, { message: "Jenis item tidak valid" }),
  ref_id: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || z.uuid().safeParse(value).success, "Item katalog tidak valid"),
  label: z
    .string()
    .trim()
    .max(160, "Nama tampilan maksimal 160 karakter")
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || value.length >= 2, {
      message: "Nama tampilan minimal 2 karakter",
    })
    .nullable()
    .optional(),
});

export type CartItemInput = z.output<typeof cartItemSchema>;

export const cartItemEditSchema = invoiceItemUpdateSchema;

export type CartItemEditInput = z.output<typeof cartItemEditSchema>;
