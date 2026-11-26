import Link from "next/link";
import { LogOut, PawPrint } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { PortalNav } from "@/components/portal-nav";
import { Button } from "@/components/ui/button";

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
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground hidden rounded-full border px-2 py-0.5 text-[11px] sm:inline">
            Portal klien
          </span>
          <form action={signOut}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground gap-1.5"
            >
              <LogOut className="size-4" />
              Keluar
            </Button>
          </form>
        </div>
      </header>

      <main className="flex-1 px-4 pt-5 pb-24">{children}</main>

      <PortalNav />
    </div>
  );
}
