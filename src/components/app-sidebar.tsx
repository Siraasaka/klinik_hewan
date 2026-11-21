"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BedDouble,
  Bell,
  CalendarDays,
  ChartColumn,
  LayoutDashboard,
  ListOrdered,
  PawPrint,
  Pill,
  Receipt,
  Scissors,
  Settings,
  Stethoscope,
  Syringe,
  Users,
  type LucideIcon,
} from "lucide-react";
import { visibleNav, type NavIcon, type StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  calendar: CalendarDays,
  queue: ListOrdered,
  patients: Users,
  medical: Stethoscope,
  pharmacy: Pill,
  vaccine: Syringe,
  boarding: BedDouble,
  grooming: Scissors,
  cashier: Receipt,
  reminder: Bell,
  report: ChartColumn,
  settings: Settings,
};

export function AppSidebar({
  role,
  onNavigate,
}: {
  role: StaffRole;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const groups = visibleNav(role);

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto px-3 py-5">
      <Link
        href="/admin"
        onClick={onNavigate}
        className="flex items-center gap-2.5 px-2"
      >
        <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
          <PawPrint className="size-4" />
        </span>
        <span className="font-heading text-base font-semibold">Klinik Hewan</span>
      </Link>

      <nav className="flex flex-1 flex-col gap-6">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="text-muted-foreground px-2 pb-2 text-[11px] font-medium tracking-wider uppercase">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);

                if (item.soon) {
                  return (
                    <li key={item.href}>
                      <span
                        aria-disabled="true"
                        className="text-muted-foreground/60 flex items-center gap-2.5 rounded-md px-2 py-2 text-sm"
                      >
                        <Icon className="size-4" />
                        <span className="flex-1">{item.label}</span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">
                          segera
                        </span>
                      </span>
                    </li>
                  );
                }

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60",
                      )}
                    >
                      <Icon className="size-4" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <p className="text-muted-foreground border-t px-2 pt-4 text-[11px] leading-relaxed">
        Sistem klinik · M0
      </p>
    </div>
  );
}
