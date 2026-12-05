import { describe, expect, it } from "vitest";
import {
  clinicProfileSchema,
  clinicProfileStatus,
  sniffImage,
  type ClinicProfile,
} from "./clinic-profile";

const base: ClinicProfile = {
  name: "Klinik",
  tagline: "",
  address: "",
  maps_url: "",
  phone: "",
  whatsapp: "0812 3456 7890",
  email: "",
  receipt_footer: "",
  opening_hours: [{ day: 1, open: "09:00", close: "16:00" }, { day: 0, closed: true }],
  socials: [{ label: "Instagram", url: "https://instagram.com/x" }],
  logo_url: null,
  landing_photo_url: "/hero-klinik.jpg",
  favicon_url: null,
  app_icon_url: null,
};

describe("clinicProfileSchema", () => {
  it("valid + normalisasi WA", () => {
    const r = clinicProfileSchema.safeParse(base);
    expect(r.success && r.data.whatsapp).toBe("6281234567890");
  });
  it("tolak jam terbalik, link http, nama kosong, gambar javascript:", () => {
    expect(clinicProfileSchema.safeParse({ ...base, opening_hours: [{ day: 1, open: "16:00", close: "09:00" }] }).success).toBe(false);
    expect(clinicProfileSchema.safeParse({ ...base, socials: [{ label: "IG", url: "http://x" }] }).success).toBe(false);
    expect(clinicProfileSchema.safeParse({ ...base, name: " " }).success).toBe(false);
    expect(clinicProfileSchema.safeParse({ ...base, logo_url: "javascript:alert(1)" }).success).toBe(false);
  });
});

describe("clinicProfileStatus", () => {
  it("menandai field minimum yang belum lengkap", () => {
    const status = clinicProfileStatus({
      ...base,
      name: " ",
      address: "",
      phone: "",
      whatsapp: "",
      opening_hours: [{ day: 0, closed: true }],
    });
    expect(status.complete).toBe(false);
    expect(status.missing).toEqual(["nama klinik", "alamat", "kontak", "jam buka"]);
  });

  it("lengkap bila nama, alamat, kontak, dan satu hari buka terisi", () => {
    expect(
      clinicProfileStatus({
        ...base,
        address: "Jl. Sehat 1",
        phone: "021-555",
      }),
    ).toEqual({ complete: true, missing: [] });
  });
});

describe("sniffImage", () => {
  it("kenali PNG/JPEG/WebP, tolak SVG", () => {
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("png");
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("jpg");
    expect(sniffImage(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
    expect(sniffImage(new TextEncoder().encode("<svg xmlns="))).toBeNull();
  });
});
