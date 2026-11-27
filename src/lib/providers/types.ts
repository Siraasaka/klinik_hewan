/**
 * Kontrak provider — WA & pembayaran.
 *
 * ATURAN ARSITEKTUR:
 * 1. Fitur tidak pernah memanggil provider langsung. Selalu lewat registry.
 * 2. Setiap provider baru wajib lulus contract test yang sama.
 * 3. MockProvider wajib ada supaya seluruh alur bisa dibangun tanpa kredensial.
 */

// ── Notifikasi ──────────────────────────────────────────────────────────────

export type NotificationProviderId = "openwa" | "fonnte" | "waba" | "mock";

export type SendStatus = "queued" | "sent" | "failed";

export type SendResult = {
  providerMessageId: string;
  status: SendStatus;
  error?: string;
};

export type DocumentPayload = {
  url: string;
  filename: string;
  caption?: string;
};

export interface NotificationProvider {
  readonly id: NotificationProviderId;

  sendText(to: string, body: string): Promise<SendResult>;

  sendTemplate(
    to: string,
    templateKey: string,
    vars: Record<string, string>,
  ): Promise<SendResult>;

  sendDocument(to: string, doc: DocumentPayload): Promise<SendResult>;

  getStatus(
    providerMessageId: string,
  ): Promise<"queued" | "sent" | "delivered" | "read" | "failed">;
}

// ── Pembayaran ──────────────────────────────────────────────────────────────

export type PaymentProviderId = "manual" | "qris-static" | "midtrans" | "xendit";

export type PaymentMethod = "cash" | "transfer" | "qris" | "card";

export type ChargeInput = {
  invoiceId: string;
  /** Rupiah bulat. */
  amount: number;
  method: PaymentMethod;
  description?: string;
  /** Wajib — mencegah tagihan ganda bila request diulang. */
  idempotencyKey: string;
  customer?: { name: string; phone?: string };
};

export type ChargeStatus = "pending" | "paid" | "failed" | "expired";

export type Charge = {
  providerRef: string;
  status: ChargeStatus;
  amount: number;
  /** Instruksi transfer / teks QRIS. */
  instructions?: string;
  /** URL gambar QRIS statis, bila provider menyediakannya. */
  qrImageUrl?: string;
  redirectUrl?: string;
  expiresAt?: string;
};

export type PaymentEvent = {
  /** ID event dari provider — dipakai untuk deduplikasi. */
  providerEventId: string;
  providerRef: string;
  status: Extract<ChargeStatus, "paid" | "failed" | "expired">;
  amount: number;
  paidAt: string;
};

export interface PaymentProvider {
  readonly id: PaymentProviderId;

  createCharge(input: ChargeInput): Promise<Charge>;

  getCharge(providerRef: string): Promise<Charge>;

  /**
   * Verifikasi signature + parsing payload. Wajib memakai raw body.
   * Provider yang tidak punya webhook boleh melempar UnsupportedOperationError.
   */
  verifyWebhook(req: {
    headers: Record<string, string>;
    rawBody: string;
  }): Promise<PaymentEvent>;

  refund?(providerRef: string, amount: number): Promise<void>;
}

export class UnsupportedOperationError extends Error {
  constructor(operation: string) {
    super(`Operasi tidak didukung oleh provider ini: ${operation}`);
    this.name = "UnsupportedOperationError";
  }
}
