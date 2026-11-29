import { z } from "zod";

export const CREATABLE_ROLES = ["vet", "receptionist", "paramedic", "admin"] as const;
export type CreatableRole = (typeof CREATABLE_ROLES)[number];

const fullName = z.string().trim().min(2, "Nama minimal 2 karakter").max(120);
const role = z.enum(CREATABLE_ROLES, { message: "Pilih peran" });

/** Undang pegawai: admin cukup isi nama, peran, email. Sisanya diisi belakangan. */
export const inviteStaffSchema = z.object({
  full_name: fullName,
  role,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Email tidak valid."),
});

export const updateStaffSchema = z
  .object({
    full_name: fullName,
    role,
    phone: z.string().trim().max(30),
    title: z.string().trim().max(20),
  })
  .transform((v) => ({ ...v, phone: v.phone || null, title: v.title || null }));
