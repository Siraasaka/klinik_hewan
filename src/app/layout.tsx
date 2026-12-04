import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/next";

// Inter + Poppins saja. Geist pernah dihapus karena variabel `--font-sans`
// miliknya menimpa Inter (lihat docs/PERFORMA-BASELINE.md, langkah 4).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Klinik Hewan — Sistem Terpadu",
    template: "%s · Klinik Hewan",
  },
  description:
    "Booking, antrean, rekam medis, resep, kasir, dan pengingat vaksin dalam satu platform.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={cn("h-full", "antialiased", inter.variable, poppins.variable, "font-sans")}
    >
      <body className="bg-background text-foreground flex min-h-full flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
