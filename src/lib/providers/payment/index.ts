import type { PaymentProvider, PaymentProviderId } from "../types";
import { ManualPaymentProvider } from "./manual";
import { StaticQrisPaymentProvider } from "./qris-static";

let cached: PaymentProvider | null = null;

/**
 * Satu-satunya pintu masuk ke provider pembayaran.
 * Menambah Midtrans/Xendit = buat adapter baru + daftarkan di sini.
 */
export function getPaymentProvider(): PaymentProvider {
  if (cached) return cached;

  const id = (process.env.PAYMENT_PROVIDER ?? "manual") as PaymentProviderId;

  switch (id) {
    case "manual":
      cached = new ManualPaymentProvider();
      break;
    case "qris-static":
      cached = new StaticQrisPaymentProvider(process.env.QRIS_IMAGE_URL ?? "");
      break;
    case "midtrans":
    case "xendit":
      throw new Error(
        `Provider "${id}" belum diimplementasikan. Tambahkan adapter di ` +
          `src/lib/providers/payment/ dan daftarkan di registry ini.`,
      );
    default:
      throw new Error(`PAYMENT_PROVIDER tidak dikenal: ${id}`);
  }

  return cached;
}

export function resetPaymentProvider(): void {
  cached = null;
}
