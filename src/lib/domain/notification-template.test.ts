import { describe, expect, it } from "vitest";
import { renderTemplate, templateSchema, templateVariables } from "./notification-template";

describe("notification template", () => {
  it("render mengisi placeholder, membiarkan yang tidak ada", () =>
    expect(renderTemplate("Halo {{client_name}} {{x}}", { client_name: "Budi" })).toBe("Halo Budi {{x}}"));
  it("variabel = daftar resmi + yang dipakai", () =>
    expect(templateVariables("invoice_due", "")).toContain("amount"));
  it("tolak variabel asing dan body kosong", () => {
    const s = templateSchema("invoice_due");
    expect(s.safeParse({ title: "T", body: "Halo {{vaccine_name}}", active: true }).success).toBe(false);
    expect(s.safeParse({ title: "T", body: " ", active: true }).success).toBe(false);
    expect(s.safeParse({ title: "T", body: "Halo {{client_name}}", active: true }).success).toBe(true);
  });
});
