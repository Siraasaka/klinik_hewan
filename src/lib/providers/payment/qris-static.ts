import {
  UnsupportedOperationError,
  type Charge,
  type ChargeInput,
  type PaymentEvent,
  type PaymentProvider,
} from "../types";

/**
 * QRIS statis milik klinik: satu gambar QR, nominal diketik manual oleh klien.
 *
 * Tidak ada webhook. Kasir mencocokkan mutasi rekening dengan invoice.
 * Ini sengaja dipilih sebagai langkah pertama sebelum memakai gateway
 * (Midtrans/Xendit) yang punya biaya transaksi.
 */
export class StaticQrisPaymentProvider implements PaymentProvider {
  readonly id = "qris-static" as const;

  constructor(private readonly qrImageUrl: string) {
    if (!qrImageUrl) {
      throw new Error("StaticQrisPaymentProvider butuh QRIS_IMAGE_URL");
    }
  }

  async createCharge(input: ChargeInput): Promise<Charge> {
    return {
      providerRef: `qris_${input.invoiceId}_${input.idempotencyKey}`,
      status: "pending",
      amount: input.amount,
      instructions: `Scan QRIS di ${this.qrImageUrl} lalu masukkan nominal sesuai tagihan.`,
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
