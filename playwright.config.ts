import { defineConfig, devices } from "playwright/test";

/**
 * E2E memakai Supabase live dari `.env.local` (bukan mode demo).
 * Jalankan: `npm run test:e2e`
 *
 * Server dev dipakai ulang bila sudah berjalan; bila belum, Playwright yang
 * menyalakannya. Timeout longgar karena `next dev` mengompilasi halaman saat
 * pertama dibuka.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 240_000,
  expect: { timeout: 25_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:3000/masuk",
        reuseExistingServer: true,
        timeout: 240_000,
      },
});
