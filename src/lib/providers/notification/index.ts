import type { NotificationProvider, NotificationProviderId } from "../types";
import { mockNotificationProvider } from "./mock";
import { OpenWaProvider } from "./openwa";

let cached: NotificationProvider | null = null;

/**
 * Satu-satunya pintu masuk ke provider notifikasi.
 * Ganti provider = ubah env, tanpa menyentuh kode fitur.
 */
export function getNotificationProvider(): NotificationProvider {
  if (cached) return cached;

  const id = (process.env.WA_PROVIDER ?? "mock") as NotificationProviderId;

  switch (id) {
    case "openwa":
      cached = new OpenWaProvider(
        process.env.WA_WORKER_URL ?? "",
        process.env.WA_WORKER_TOKEN ?? "",
      );
      break;
    case "mock":
      cached = mockNotificationProvider;
      break;
    case "fonnte":
    case "waba":
      throw new Error(
        `Provider "${id}" belum diimplementasikan. Tambahkan adapter baru di ` +
          `src/lib/providers/notification/ dan daftarkan di registry ini.`,
      );
    default:
      throw new Error(`WA_PROVIDER tidak dikenal: ${id}`);
  }

  return cached;
}

/** Dipakai test untuk mereset cache antar kasus. */
export function resetNotificationProvider(): void {
  cached = null;
}
