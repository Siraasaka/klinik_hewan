import { afterEach, describe, expect, it, vi } from "vitest";
import { MockNotificationProvider } from "./notification/mock";
import { OpenWaProvider } from "./notification/openwa";
import { ManualPaymentProvider } from "./payment/manual";
import { StaticQrisPaymentProvider } from "./payment/qris-static";
import {
  UnsupportedOperationError,
  type NotificationProvider,
  type PaymentProvider,
} from "./types";

/**
 * Contract test: setiap adapter harus lulus rangkaian uji yang sama.
 * Menambah provider baru berarti menambah satu baris di `describe.each`.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// ── Notifikasi ──────────────────────────────────────────────────────────────

describe.each<[string, () => NotificationProvider]>([
  ["MockNotificationProvider", () => new MockNotificationProvider()],
  [
    "OpenWaProvider",
    () => {
      vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ id: "wamid.abc", status: "sent" })));
      return new OpenWaProvider("https://wa.test", "token-123");
    },
  ],
])("kontrak notifikasi — %s", (_name, make) => {
  it("mengirim teks dan mengembalikan id pesan", async () => {
    const provider = make();
    const result = await provider.sendText("6281234567890", "Halo");

    expect(result.providerMessageId).toBeTruthy();
    expect(["queued", "sent"]).toContain(result.status);
  });

  it("mengirim template dengan variabel", async () => {
    const provider = make();
    const result = await provider.sendTemplate("6281234567890", "booking_confirmed", {
      client_name: "Budi",
    });

    expect(result.providerMessageId).toBeTruthy();
  });

  it("mengirim dokumen", async () => {
    const provider = make();
    const result = await provider.sendDocument("6281234567890", {
      url: "https://cdn.test/struk.pdf",
      filename: "struk.pdf",
    });

    expect(result.providerMessageId).toBeTruthy();
  });

  it("mengembalikan status yang dikenal", async () => {
    const provider = make();
    const status = await provider.getStatus("wamid.abc");
    expect(["queued", "sent", "delivered", "read", "failed"]).toContain(status);
  });
});

describe("MockNotificationProvider", () => {
  it("menyimpan riwayat pesan untuk pemeriksaan", async () => {
    const provider = new MockNotificationProvider();
    await provider.sendText("628111", "Pesan pertama");
    await provider.sendText("628222", "Pesan kedua");

    expect(provider.sentMessages()).toHaveLength(2);
    expect(provider.sentMessages()[0].body).toBe("Pesan pertama");
  });
});

describe("OpenWaProvider", () => {
  it("menolak dibuat tanpa URL atau token", () => {
    expect(() => new OpenWaProvider("", "token")).toThrow(/WA_WORKER_URL/);
    expect(() => new OpenWaProvider("https://wa.test", "")).toThrow(/WA_WORKER_TOKEN/);
  });

  it("mengirim header Authorization dan body JSON", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ id: "wamid.1", status: "queued" }));
    vi.stubGlobal("fetch", fetchMock);

    const provider = new OpenWaProvider("https://wa.test", "rahasia");
    await provider.sendText("628123", "Halo");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://wa.test/messages/text");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer rahasia");
    expect(JSON.parse(init.body as string)).toEqual({ to: "628123", body: "Halo" });
  });

  it("mengembalikan status failed saat worker menolak", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "session tidak aktif" }, 503)),
    );

    const provider = new OpenWaProvider("https://wa.test", "token");
    const result = await provider.sendText("628123", "Halo");

    expect(result.status).toBe("failed");
    expect(result.error).toBe("session tidak aktif");
  });
});

// ── Pembayaran ──────────────────────────────────────────────────────────────

describe.each<[string, () => PaymentProvider]>([
  ["ManualPaymentProvider", () => new ManualPaymentProvider()],
  ["StaticQrisPaymentProvider", () => new StaticQrisPaymentProvider("https://cdn.test/qris.png")],
])("kontrak pembayaran — %s", (_name, make) => {
  it("membuat charge pending dengan nominal yang sama", async () => {
    const provider = make();
    const charge = await provider.createCharge({
      invoiceId: "inv-1",
      amount: 215000,
      method: "qris",
      idempotencyKey: "idem-1",
    });

    expect(charge.status).toBe("pending");
    expect(charge.amount).toBe(215000);
    expect(charge.providerRef).toContain("inv-1");
    expect(charge.instructions).toBeTruthy();
    if (provider.id === "qris-static") expect(charge.qrImageUrl).toBe("https://cdn.test/qris.png");
  });

  it("menghasilkan providerRef berbeda untuk invoice berbeda", async () => {
    const provider = make();
    const a = await provider.createCharge({
      invoiceId: "inv-1",
      amount: 1000,
      method: "cash",
      idempotencyKey: "a",
    });
    const b = await provider.createCharge({
      invoiceId: "inv-2",
      amount: 1000,
      method: "cash",
      idempotencyKey: "b",
    });

    expect(a.providerRef).not.toBe(b.providerRef);
  });
});

describe("provider tanpa webhook", () => {
  it("melempar UnsupportedOperationError dengan jelas", async () => {
    const manual = new ManualPaymentProvider();
    await expect(manual.verifyWebhook()).rejects.toBeInstanceOf(UnsupportedOperationError);
    await expect(manual.getCharge("x")).rejects.toBeInstanceOf(UnsupportedOperationError);
  });

  it("QRIS statis tetap bisa dipakai tanpa gambar untuk fallback kasir", async () => {
    const charge = await new StaticQrisPaymentProvider("").createCharge({
      invoiceId: "inv-1", amount: 1000, method: "qris", idempotencyKey: "idem",
    });
    expect(charge.qrImageUrl).toBeUndefined();
  });
});
