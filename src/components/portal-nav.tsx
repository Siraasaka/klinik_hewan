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
  { href: "/portal/kabar", label: "Kabar", icon: ClipboardList },
  { href: "/portal/tagihan", label: "Tagihan", icon: Wallet },
  { href: "/portal/akun", label: "Akun", icon: CircleUser },
];

function isActive(pathname: string, href: string) {
  return href === "/portal"
    ? pathname === "/portal"
    : pathname.startsWith(href);
}

/** Menu di header, hanya tampil di layar lebar (tablet/laptop). */
export function PortalTopNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi portal"
      data-tour="client-nav"
      className="hidden md:block"
    >
      <ul className="flex items-center gap-1">
        {ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                data-tour={`client-nav:${item.href}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Menu bawah ala aplikasi, hanya di HP. */
export function PortalNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi portal"
      data-tour="client-nav"
      className="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t md:hidden pb-[env(safe-area-inset-bottom)] backdrop-blur-sm"
    >
      <ul className="mx-auto flex w-full max-w-md items-stretch justify-between px-2">
        {ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                data-tour={`client-nav:${item.href}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground",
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
