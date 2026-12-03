import { describe, expect, it } from "vitest";
import {
  assertProfilePhoto,
  profilePhotoPath,
  ProfilePhotoError,
  PROFILE_PHOTO_MAX_BYTES,
} from "./profile-photo";

const ID = "0b9d9f8e-6c1a-4f2b-9d3e-5a6b7c8d9e0f";
const file = (patch: Partial<{ name: string; type: string; size: number }> = {}) => ({
  name: "foto.jpg",
  type: "image/jpeg",
  size: 1024,
  ...patch,
});

describe("assertProfilePhoto", () => {
  it("menerima JPEG/PNG/WebP di bawah batas", () => {
    expect(() => assertProfilePhoto(file())).not.toThrow();
    expect(() => assertProfilePhoto(file({ type: "image/png" }))).not.toThrow();
    expect(() =>
      assertProfilePhoto(file({ type: "image/webp", size: PROFILE_PHOTO_MAX_BYTES })),
    ).not.toThrow();
  });

  it("menolak file kosong, kebesaran, dan tipe lain", () => {
    expect(() => assertProfilePhoto(file({ size: 0 }))).toThrow(ProfilePhotoError);
    expect(() => assertProfilePhoto(file({ size: PROFILE_PHOTO_MAX_BYTES + 1 }))).toThrow(
      /5 MB/,
    );
    expect(() => assertProfilePhoto(file({ type: "application/pdf" }))).toThrow(
      ProfilePhotoError,
    );
  });
});

describe("profilePhotoPath", () => {
  it("memakai folder entitas dan id", () => {
    expect(profilePhotoPath("client", ID)).toBe(`clients/${ID}`);
    expect(profilePhotoPath("pet", ID)).toBe(`pets/${ID}`);
  });

  it("menolak id bukan uuid", () => {
    expect(() => profilePhotoPath("pet", "bukan-uuid")).toThrow(ProfilePhotoError);
  });
});
