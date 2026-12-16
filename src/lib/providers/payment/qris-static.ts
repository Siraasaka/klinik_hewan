import {
  UnsupportedOperationError,
  type Charge,
  type ChargeInput,
  type PaymentEvent,
  type PaymentProvider,
} from "../types";

export class StaticQrisPaymentProvider implements PaymentProvider {
  readonly id = "qris-static" as const;

  constructor(private readonly qrImageUrl: string) {
  }

  async createCharge(input: ChargeInput): Promise<Charge> {
    return {
      providerRef: `qris_${input.invoiceId}_${input.idempotencyKey}`,
      status: "pending",
      amount: input.amount,
      instructions: `Scan QRIS di ${this.qrImageUrl} lalu masukkan nominal sesuai tagihan.`,
      ...(this.qrImageUrl ? { qrImageUrl: this.qrImageUrl } : {}),
    };
  }

  async getCharge(providerRef: string): Promise<Charge> {
    throw new UnsupportedOperationError(
      `StaticQrisPaymentProvider.getCharge(${providerRef})`,
    );
  }

  async verifyWebhook(): Promise<PaymentEvent> {
    throw new UnsupportedOperationError("StaticQrisPaymentProvider.verifyWebhook");
  }
}
