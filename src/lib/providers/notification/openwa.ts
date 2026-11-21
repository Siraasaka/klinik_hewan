import type {
  DocumentPayload,
  NotificationProvider,
  SendResult,
} from "../types";

type WorkerSendResponse = {
  id?: string;
  status?: "queued" | "sent" | "failed";
  error?: string;
};

/**
 * Adapter open-wa. Berbicara ke worker terpisah (Chromium + WhatsApp Web),
 * bukan ke WhatsApp langsung — worker tidak bisa jalan di serverless Vercel.
 *
 * Worker diharapkan mengekspos:
 *   POST {WA_WORKER_URL}/messages/text
 *   POST {WA_WORKER_URL}/messages/template
 *   POST {WA_WORKER_URL}/messages/document
 *   GET  {WA_WORKER_URL}/messages/{id}
 * dengan header `Authorization: Bearer {WA_WORKER_TOKEN}`.
 */
export class OpenWaProvider implements NotificationProvider {
  readonly id = "openwa" as const;

  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {
    if (!baseUrl || !token) {
      throw new Error(
        "OpenWaProvider butuh WA_WORKER_URL dan WA_WORKER_TOKEN. " +
          "Gunakan WA_PROVIDER=mock selama worker belum siap.",
      );
    }
  }

  sendText(to: string, body: string): Promise<SendResult> {
    return this.post("/messages/text", { to, body });
  }

  sendTemplate(
    to: string,
    templateKey: string,
    vars: Record<string, string>,
  ): Promise<SendResult> {
    return this.post("/messages/template", { to, templateKey, vars });
  }

  sendDocument(to: string, doc: DocumentPayload): Promise<SendResult> {
    return this.post("/messages/document", { to, ...doc });
  }

  async getStatus(providerMessageId: string) {
    const res = await fetch(`${this.baseUrl}/messages/${providerMessageId}`, {
      headers: this.headers(),
      cache: "no-store",
    });
    if (!res.ok) return "failed" as const;
    const json = (await res.json()) as { status?: string };
    const status = json.status;
    if (status === "queued" || status === "sent" || status === "delivered" || status === "read") {
      return status;
    }
    return "failed" as const;
  }

  private headers(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.token}`,
    };
  }

  private async post(path: string, payload: unknown): Promise<SendResult> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(payload),
    });

    const json = (await res.json().catch(() => ({}))) as WorkerSendResponse;

    if (!res.ok || !json.id) {
      return {
        providerMessageId: "",
        status: "failed",
        error: json.error ?? `Worker menolak permintaan (HTTP ${res.status})`,
      };
    }

    return {
      providerMessageId: json.id,
      status: json.status ?? "queued",
    };
  }
}
