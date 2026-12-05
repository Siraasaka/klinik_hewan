"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { findNavItem, type StaffRole } from "@/lib/nav";

/** Bar atas khusus HP. Di tablet/laptop menu sudah tampil di sidebar. */
export function AdminTopbar({
  role,
  name,
  demo,
}: {
  role: StaffRole;
  name: string;
  demo: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const title = findNavItem(pathname)?.label ?? "Beranda";

  return (
    <header className="bg-background/90 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-2 backdrop-blur-sm md:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label="Buka menu"
            data-tour="menu"
          >
            <Menu className="size-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 border-0 p-0">
          <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
          <AppSidebar
            role={role}
            name={name}
            demo={demo}
            onNavigate={() => setOpen(false)}
          />
        </SheetContent>
      </Sheet>
      <p className="font-heading text-base font-semibold">{title}</p>
    </header>
  );
}
