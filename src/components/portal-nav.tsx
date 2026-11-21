"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarPlus,
  CircleUser,
  ClipboardList,
  House,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/portal", label: "Beranda", icon: House },
  { href: "/portal/booking", label: "Booking", icon: CalendarPlus },
  { href: "/portal/riwayat", label: "Riwayat", icon: ClipboardList },
  { href: "/portal/tagihan", label: "Tagihan", icon: Wallet },
  { href: "/portal/akun", label: "Akun", icon: CircleUser },
];

export function PortalNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi portal"
      className="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-sm"
    >
      <ul className="mx-auto flex w-full max-w-md items-stretch justify-between px-2">
        {ITEMS.map((item) => {
          const active =
            item.href === "/portal"
              ? pathname === "/portal"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className={cn("size-5", active && "stroke-[2.4]")} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
