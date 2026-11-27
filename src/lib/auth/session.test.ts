import { describe, expect, it } from "vitest";
import { isActiveStaff } from "./session";

describe("isActiveStaff", () => {
  it("menolak staf yang dinonaktifkan", () => {
    expect(isActiveStaff({ active: false })).toBe(false);
    expect(isActiveStaff(null)).toBe(false);
  });

  it("menerima staf aktif", () => {
    expect(isActiveStaff({ active: true })).toBe(true);
  });
});
