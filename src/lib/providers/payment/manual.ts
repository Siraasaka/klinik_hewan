import {
  UnsupportedOperationError,
  type Charge,
  type ChargeInput,
  type PaymentEvent,
  type PaymentProvider,
} from "../types";

/**
 * Pembayaran manual: tunai atau transfer yang dikonfirmasi kasir di aplikasi.
 *
 * Provider ini tidak punya webhook dan tidak menyimpan status —
 * sumber kebenaran status ada di tabel `payments` milik kita.
 */
export class ManualPaymentProvider implements PaymentProvider {
  readonly id = "manual" as const;

  async createCharge(input: ChargeInput): Promise<Charge> {
    return {
      providerRef: `manual_${input.invoiceId}_${input.idempotencyKey}`,
      status: "pending",
      amount: input.amount,
      instructions:
        input.method === "cash"
          ? "Terima pembayaran tunai di kasir."
          : "Catat transfer manual, lalu konfirmasi di menu Kasir.",
    };
  }

  async getCharge(providerRef: string): Promise<Charge> {
    throw new UnsupportedOperationError(
      `ManualPaymentProvider.getCharge(${providerRef})`,
    );
  }

  async verifyWebhook(): Promise<PaymentEvent> {
    throw new UnsupportedOperationError("ManualPaymentProvider.verifyWebhook");
  }
}
