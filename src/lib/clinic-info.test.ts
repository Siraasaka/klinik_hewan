import { describe, expect, it } from "vitest";
import { CLINIC_INFO, clinicInfoFromProfile, openingHourLines } from "./clinic-info";
import type { ClinicProfile } from "@/lib/domain/clinic-profile";

describe("openingHourLines", () => {
  it("pakai jam bawaan saat Pengaturan belum diisi", () => {
    expect(openingHourLines([])).toEqual([
      { label: "Senin - Sabtu", value: "09.00 - 16.00" },
      { label: "Minggu", value: "Tutup" },
    ]);
  });

  it("gabungkan hari berurutan dan pisahkan jam berbeda", () => {
    const lines = openingHourLines([
      { day: 1, open: "08:00", close: "15:00" },
      { day: 2, open: "08:00", close: "15:00" },
      { day: 3, open: "10:00", close: "18:00" },
      { day: 0, closed: true },
    ]);
    expect(lines).toEqual([
      { label: "Senin - Selasa", value: "08.00 - 15.00" },
      { label: "Rabu", value: "10.00 - 18.00" },
      { label: "Kamis - Minggu", value: "Tutup" },
    ]);
  });
});

describe("clinicInfoFromProfile", () => {
  const profile: ClinicProfile = {
    name: "Klinik Sehat",
    tagline: "Rawat dengan sayang",
    address: "Jl. Mawar 1",
    maps_url: "",
    phone: "",
    whatsapp: "6281234567890",
    email: "",
    receipt_footer: "",
    opening_hours: [{ day: 1, open: "09:00", close: "16:00" }],
    socials: [
      { label: "Instagram", url: "https://instagram.com/klinik-sehat/" },
      { label: "Tidak dikenal", url: "https://example.com/x" },
    ],
    logo_url: null,
    landing_photo_url: null,
    favicon_url: null,
    app_icon_url: null,
  };

  it("petakan nama, tagline, jam, dan sosmed yang dikenal", () => {
    const info = clinicInfoFromProfile(profile);
    expect(info.name).toBe("Klinik Sehat");
    expect(info.tagline).toBe("Rawat dengan sayang");
    expect(info.openingHours).toEqual(profile.opening_hours);
    expect(info.socials).toEqual([
      { platform: "instagram", handle: "klinik-sehat", url: "https://instagram.com/klinik-sehat/" },
    ]);
  });

  it("kembali ke bawaan saat profil belum ada atau nama kosong", () => {
    expect(clinicInfoFromProfile(null).name).toBe(CLINIC_INFO.name);
    expect(clinicInfoFromProfile({ ...profile, name: "" }).name).toBe(CLINIC_INFO.name);
    expect(clinicInfoFromProfile({ ...profile, tagline: "" }).tagline).toBeNull();
  });
});
