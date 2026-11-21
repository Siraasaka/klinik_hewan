import { describe, expect, it } from "vitest";
import {
  processOutbox,
  retryDelaySeconds,
  type OutboxMessage,
  type OutboxStore,
} from "./outbox";
import type { NotificationProvider, SendResult } from "@/lib/providers/types";

const NOW = new Date("2026-11-20T10:00:00.000Z");

function message(overrides: Partial<OutboxMessage> = {}): OutboxMessage {
  return {
    id: "m1",
    idempotencyKey: "k1",
    to: "6281234567890",
    body: "Halo",
    status: "pending",
    attempts: 0,
    maxAttempts: 5,
    scheduledAt: NOW.toISOString(),
    ...overrides,
  };
}

class FakeStore implements OutboxStore {
  claimed: OutboxMessage[] = [];
  sent: Array<{ id: string; providerMessageId: string }> = [];
  failed: Array<{ id: string; error: string; retryAt: string | null }> = [];

  constructor(private readonly messages: OutboxMessage[]) {}

  async claim(): Promise<OutboxMessage[]> {
    this.claimed = this.messages;
    return this.messages;
  }

  async markSent(id: string, providerMessageId: string): Promise<void> {
    this.sent.push({ id, providerMessageId });
  }

  async markFailed(id: string, error: string, retryAt: string | null): Promise<void> {
    this.failed.push({ id, error, retryAt });
  }
}

function provider(behaviour: () => Promise<SendResult>): NotificationProvider {
  return {
    id: "mock",
    sendText: behaviour,
    sendTemplate: behaviour,
    sendDocument: behaviour,
    getStatus: async () => "sent",
  };
}

describe("processOutbox", () => {
  it("mengirim pesan pending lalu menandainya terkirim", async () => {
    const store = new FakeStore([message()]);
    const result = await processOutbox({
      store,
      provider: provider(async () => ({ providerMessageId: "wamid.1", status: "sent" })),
      now: NOW,
    });

    expect(result).toEqual({ sent: 1, retried: 0, dead: 0 });
    expect(store.sent).toEqual([{ id: "m1", providerMessageId: "wamid.1" }]);
    expect(store.failed).toHaveLength(0);
  });

  it("menjadwalkan retry dengan backoff saat provider melempar error", async () => {
    const store = new FakeStore([message({ attempts: 0 })]);
    const result = await processOutbox({
      store,
      provider: provider(async () => {
        throw new Error("worker mati");
      }),
      now: NOW,
    });

    expect(result).toEqual({ sent: 0, retried: 1, dead: 0 });
    expect(store.failed[0].error).toBe("worker mati");
    // Percobaan pertama → tunggu 60 detik.
    expect(store.failed[0].retryAt).toBe("2026-11-20T10:01:00.000Z");
  });

  it("memakai jeda backoff yang makin panjang", async () => {
    const store = new FakeStore([message({ attempts: 2 })]);
    await processOutbox({
      store,
      provider: provider(async () => ({ providerMessageId: "", status: "failed", error: "nomor invalid" })),
      now: NOW,
    });
    // attempts 2 → percobaan ke-3 → 900 detik.
    expect(store.failed[0].retryAt).toBe("2026-11-20T10:15:00.000Z");
  });

  it("memindahkan pesan ke dead setelah batas percobaan", async () => {
    const store = new FakeStore([message({ attempts: 4, maxAttempts: 5 })]);
    const result = await processOutbox({
      store,
      provider: provider(async () => {
        throw new Error("gagal terus");
      }),
      now: NOW,
    });

    expect(result).toEqual({ sent: 0, retried: 0, dead: 1 });
    expect(store.failed[0].retryAt).toBeNull();
  });

  it("menghormati maxAttempts yang lebih kecil", async () => {
    const store = new FakeStore([message({ attempts: 1, maxAttempts: 2 })]);
    const result = await processOutbox({
      store,
      provider: provider(async () => {
        throw new Error("x");
      }),
      now: NOW,
    });
    expect(result.dead).toBe(1);
    expect(store.failed[0].retryAt).toBeNull();
  });

  it("melanjutkan pesan lain walau satu gagal", async () => {
    const store = new FakeStore([message({ id: "m1" }), message({ id: "m2", idempotencyKey: "k2" })]);
    let call = 0;
    const result = await processOutbox({
      store,
      provider: provider(async () => {
        call += 1;
        if (call === 1) throw new Error("gagal");
        return { providerMessageId: "wamid.2", status: "sent" };
      }),
      now: NOW,
    });

    expect(result).toEqual({ sent: 1, retried: 1, dead: 0 });
    expect(store.sent[0].id).toBe("m2");
  });
});

describe("retryDelaySeconds", () => {
  it("mengembalikan null setelah daftar backoff habis", () => {
    expect(retryDelaySeconds(1)).toBe(60);
    expect(retryDelaySeconds(4)).toBe(3600);
    expect(retryDelaySeconds(5)).toBeNull();
  });
});
