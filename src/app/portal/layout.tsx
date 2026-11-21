import Link from "next/link";
import { PawPrint } from "lucide-react";
import { PortalNav } from "@/components/portal-nav";

// Portal klien selalu bergantung pada sesi.
export const instant = false;

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col border-x">
      <header className="bg-background/90 sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 backdrop-blur-sm">
        <Link href="/portal" className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-lg">
            <PawPrint className="size-4" />
          </span>
          <span className="font-heading text-sm font-semibold">Klinik Hewan</span>
        </Link>
        <span className="text-muted-foreground rounded-full border px-2 py-0.5 text-[11px]">
          Portal klien
        </span>
      </header>

      <main className="flex-1 px-4 pt-5 pb-24">{children}</main>

      <PortalNav />
    </div>
  );
}
