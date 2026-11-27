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
  LogOut,
  PawPrint,
  Pill,
  Receipt,
  Scissors,
  Settings,
  UserCog,
  Stethoscope,
  Syringe,
  Users,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "@/app/actions/auth";
import {
  STAFF_ROLE_LABEL,
  visibleNav,
  type NavIcon,
  type StaffRole,
} from "@/lib/nav";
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
  staff: UserCog,
};

function initialsOf(name: string) {
  return (
    name
      .replace(/^drh\.\s*/i, "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "KH"
  );
}

function GroupLabel({ title }: { title: string }) {
  return (
    <p className="px-3 pt-2 pb-2 text-[13px] font-bold tracking-wider text-white uppercase">{title}</p>
  );
}

export function AppSidebar({
  role,
  name,
  demo = false,
  onNavigate,
}: {
  role: StaffRole;
  name: string;
  demo?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const groups = visibleNav(role);

  return (
    <div className="bg-sidebar text-sidebar-foreground flex h-full flex-col">
      <Link
        href="/admin"
        onClick={onNavigate}
        className="flex h-16 shrink-0 items-center gap-2.5 px-5"
      >
        <span className="bg-sidebar-primary text-sidebar-primary-foreground grid size-8 place-items-center rounded-lg">
          <PawPrint className="size-4" />
        </span>
        <span className="font-heading text-[15px] font-semibold text-white">
          Klinik Hewan
        </span>
      </Link>

      <nav
        aria-label="Menu utama"
        className="no-scrollbar flex flex-1 flex-col gap-5 overflow-y-auto px-3 pt-2 pb-4"
      >
        {groups.map((group) => (
          <div key={group.title}>
            <GroupLabel title={group.title} />
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);

                if (item.soon) {
                  return (
                    <li key={item.href}>
                      <span
                        aria-disabled="true"
                        className="text-sidebar-foreground/40 flex h-10 items-center gap-3 rounded-lg px-3 text-sm"
                      >
                        <Icon className="size-[18px]" />
                        <span className="flex-1">{item.label}</span>
                        <span className="text-[10px] tracking-wide uppercase">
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
                        "flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          : "text-sidebar-foreground/85 hover:bg-sidebar-accent/50 hover:text-white",
                      )}
                    >
                      <Icon className="size-[18px]" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-sidebar-border shrink-0 border-t p-3">
        {demo && (
          <p className="text-sidebar-foreground/70 mb-2 px-2 text-xs">
            Mode demo, database belum tersambung
          </p>
        )}
        <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
          <span className="bg-sidebar-accent grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white">
            {initialsOf(name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{name}</p>
            <p className="text-sidebar-foreground/65 text-xs">
              {STAFF_ROLE_LABEL[role]}
            </p>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              aria-label="Keluar"
              title="Keluar"
              className="text-sidebar-foreground/70 hover:bg-sidebar-accent/60 grid size-9 place-items-center rounded-lg hover:text-white"
            >
              <LogOut className="size-[18px]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
