import Link from "next/link";
import { LogOut, PawPrint } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { ClientTour, ClientTourButton } from "@/components/client-tour";
import { PortalNav, PortalTopNav } from "@/components/portal-nav";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";

// Portal klien selalu bergantung pada sesi.
export const instant = false;

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-background/90 sticky top-0 z-30 border-b backdrop-blur-sm">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4 md:h-16 md:px-6">
          <Link href="/portal" className="flex items-center gap-2">
            <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-lg">
              <PawPrint className="size-4" />
            </span>
            <span className="font-heading text-sm font-semibold">
              Klinik Hewan
            </span>
          </Link>
          <PortalTopNav />
          <div className="flex items-center gap-1">
            <ClientTourButton />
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
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 md:px-6 md:pt-8 md:pb-12">
        {children}
      </main>

      <PortalNav />
      {session?.ownerId && <ClientTour userId={session.userId} />}
    </div>
  );
}
