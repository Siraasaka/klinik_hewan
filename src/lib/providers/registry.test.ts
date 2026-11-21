import { describe, expect, it, vi } from "vitest";

/**
 * Registry adalah satu-satunya pintu masuk fitur ke provider.
 * Test ini memastikan env salah tidak diam-diam memakai provider yang salah.
 */

describe("getNotificationProvider", () => {
  it("default ke mock tanpa konfigurasi", async () => {
    vi.resetModules();
    delete process.env.WA_PROVIDER;
    const { getNotificationProvider } = await import("./notification");
    expect(getNotificationProvider().id).toBe("mock");
  });

  it("menolak provider yang belum ada", async () => {
    vi.resetModules();
    process.env.WA_PROVIDER = "fonnte";
    const { getNotificationProvider } = await import("./notification");
    expect(() => getNotificationProvider()).toThrow(/belum diimplementasikan/);
  });

  it("menolak nilai env yang tidak dikenal", async () => {
    vi.resetModules();
    process.env.WA_PROVIDER = "ngawur";
    const { getNotificationProvider } = await import("./notification");
    expect(() => getNotificationProvider()).toThrow(/tidak dikenal/);
  });

  it("membangun OpenWaProvider dari env", async () => {
    vi.resetModules();
    process.env.WA_PROVIDER = "openwa";
    process.env.WA_WORKER_URL = "https://wa.test";
    process.env.WA_WORKER_TOKEN = "token";
    const { getNotificationProvider } = await import("./notification");
    expect(getNotificationProvider().id).toBe("openwa");
  });
});

describe("getPaymentProvider", () => {
  it("default ke manual", async () => {
    vi.resetModules();
    delete process.env.PAYMENT_PROVIDER;
    const { getPaymentProvider } = await import("./payment");
    expect(getPaymentProvider().id).toBe("manual");
  });

  it("menolak gateway yang belum diimplementasikan", async () => {
    vi.resetModules();
    process.env.PAYMENT_PROVIDER = "midtrans";
    const { getPaymentProvider } = await import("./payment");
    expect(() => getPaymentProvider()).toThrow(/belum diimplementasikan/);
  });
});
