import { describe, expect, it } from "vitest";
import { buildSession, hasAuthCookie, isActiveStaff, type StaffProfile } from "./session";

describe("isActiveStaff", () => {
  it("menolak staf yang dinonaktifkan", () => {
    expect(isActiveStaff({ active: false })).toBe(false);
    expect(isActiveStaff(null)).toBe(false);
  });

  it("menerima staf aktif", () => {
    expect(isActiveStaff({ active: true })).toBe(true);
  });
});

describe("hasAuthCookie", () => {
  it("mendeteksi cookie sesi Supabase, termasuk potongan chunk", () => {
    expect(hasAuthCookie([{ name: "sb-qbohhnodbckqmftepkqw-auth-token.0" }])).toBe(true);
    expect(hasAuthCookie([{ name: "sb-qbohhnodbckqmftepkqw-auth-token" }])).toBe(true);
  });

  it("mengabaikan cookie lain dan request tanpa cookie", () => {
    expect(hasAuthCookie([{ name: "sb-qbohhnodbckqmftepkqw-auth-token-code-verifier" }])).toBe(
      true,
    );
    expect(hasAuthCookie([{ name: "theme" }, { name: "NEXT_LOCALE" }])).toBe(false);
    expect(hasAuthCookie([])).toBe(false);
  });
});

const user = { id: "user-1", email: "staf@klinik.test" };const activeStaff: StaffProfile = {
  id: "user-1",
  full_name: "Siti",
  role: "vet",
  title: "drh.",
  active: true,
};

describe("buildSession", () => {
  it("staf aktif menjadi staff dan tautan pemilik ikut terbawa", () => {
    const session = buildSession(user, activeStaff, { owner_id: "owner-9" });
    expect(session.staff?.role).toBe("vet");
    expect(session.ownerId).toBe("owner-9");
  });

  it("staf nonaktif tidak menjadi staff walau tautan pemilik ada", () => {
    const session = buildSession(user, { ...activeStaff, active: false }, { owner_id: "owner-9" });
    expect(session.staff).toBeNull();
    expect(session.ownerId).toBe("owner-9");
  });

  it("klien hanya membawa ownerId", () => {
    const session = buildSession({ id: "user-2", email: "klien@klinik.test" }, null, {
      owner_id: "owner-3",
    });
    expect(session.staff).toBeNull();
    expect(session.ownerId).toBe("owner-3");
    expect(session.userId).toBe("user-2");
  });

  it("akun tanpa staf maupun tautan pemilik tetap valid", () => {
    const session = buildSession(user, null, null);
    expect(session.staff).toBeNull();
    expect(session.ownerId).toBeNull();
    expect(session.email).toBe("staf@klinik.test");
  });
});
