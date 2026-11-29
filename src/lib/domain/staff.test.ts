import { describe, expect, it } from "vitest";
import { inviteStaffSchema, updateStaffSchema } from "./staff";

describe("inviteStaffSchema", () => {
  const ok = { full_name: "Sari", email: "Sari@Klinik.ID", role: "vet" };
  it("cukup nama, peran, email; email dinormalisasi", () => {
    const r = inviteStaffSchema.safeParse(ok);
    expect(r.success && r.data.email).toBe("sari@klinik.id");
  });
  it("tolak peran owner, email jelek, nama pendek", () => {
    expect(inviteStaffSchema.safeParse({ ...ok, role: "owner" }).success).toBe(false);
    expect(inviteStaffSchema.safeParse({ ...ok, email: "sari" }).success).toBe(false);
    expect(inviteStaffSchema.safeParse({ ...ok, full_name: "S" }).success).toBe(false);
  });
});

describe("updateStaffSchema", () => {
  it("telepon & gelar kosong jadi null", () => {
    const r = updateStaffSchema.safeParse({ full_name: "Sari", role: "vet", phone: "", title: "" });
    expect(r.success && r.data).toMatchObject({ phone: null, title: null });
  });
});
