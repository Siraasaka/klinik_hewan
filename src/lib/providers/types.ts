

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


export type PaymentProviderId = "manual" | "qris-static" | "midtrans" | "xendit";

export type PaymentMethod = "cash" | "transfer" | "qris" | "card";

export type ChargeInput = {
  invoiceId: string;
  amount: number;
  method: PaymentMethod;
  description?: string;
  idempotencyKey: string;
  customer?: { name: string; phone?: string };
};

export type ChargeStatus = "pending" | "paid" | "failed" | "expired";

export type Charge = {
  providerRef: string;
  status: ChargeStatus;
  amount: number;
  instructions?: string;
  qrImageUrl?: string;
  redirectUrl?: string;
  expiresAt?: string;
};

export type PaymentEvent = {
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
