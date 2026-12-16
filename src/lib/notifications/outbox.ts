import type { NotificationProvider, SendResult } from "@/lib/providers/types";


export type OutboxStatus = "pending" | "processing" | "sent" | "failed" | "dead";

export type OutboxMessage = {
  id: string;
  idempotencyKey: string;
  to: string;
  body: string;
  templateKey?: string | null;
  payload?: Record<string, unknown> | null;
  status: OutboxStatus;
  attempts: number;
  maxAttempts: number;
  scheduledAt: string;
};

export type OutboxStore = {
  claim(now: string, limit: number): Promise<OutboxMessage[]>;
  markSent(id: string, providerMessageId: string, at: string): Promise<void>;
  markFailed(id: string, error: string, retryAt: string | null, at: string): Promise<void>;
};

export type ProcessResult = {
  sent: number;
  retried: number;
  dead: number;
};

export const RETRY_DELAYS_SECONDS = [60, 300, 900, 3600] as const;

export function retryDelaySeconds(attempt: number): number | null {
  return RETRY_DELAYS_SECONDS[attempt - 1] ?? null;
}

export async function processOutbox(params: {
  store: OutboxStore;
  provider: NotificationProvider;
  now?: Date;
  limit?: number;
}): Promise<ProcessResult> {
  const { store, provider, limit = 20 } = params;
  const now = params.now ?? new Date();
  const result: ProcessResult = { sent: 0, retried: 0, dead: 0 };

  const messages = await store.claim(now.toISOString(), limit);

  for (const message of messages) {
    let sendResult: SendResult;

    try {
      sendResult = await provider.sendText(message.to, message.body);
    } catch (error) {
      await fail(message, errorMessage(error));
      continue;
    }

    if (sendResult.status === "failed") {
      await fail(message, sendResult.error ?? "Provider mengembalikan status failed");
      continue;
    }

    await store.markSent(message.id, sendResult.providerMessageId, now.toISOString());
    result.sent += 1;
  }

  return result;

  async function fail(message: OutboxMessage, error: string): Promise<void> {
    const attempts = message.attempts + 1;
    const delay = retryDelaySeconds(attempts);

    if (attempts >= message.maxAttempts || delay === null) {
      await store.markFailed(message.id, error, null, now.toISOString());
      result.dead += 1;
      return;
    }

    const retryAt = new Date(now.getTime() + delay * 1000).toISOString();
    await store.markFailed(message.id, error, retryAt, now.toISOString());
    result.retried += 1;
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
