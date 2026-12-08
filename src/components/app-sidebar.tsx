"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BedDouble,
  Bell,
  CalendarDays,
  ChartColumn,
  ChevronDown,
  CircleHelp,
  FileText,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  PawPrint,
  Pill,
  Receipt,
  Scissors,
  ScrollText,
  Settings,
  Stethoscope,
  Syringe,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { TOUR_EVENT } from "@/components/staff-tour";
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
  exam: Stethoscope,
  medical: FileText,
  pharmacy: Pill,
  vaccine: Syringe,
  boarding: BedDouble,
  grooming: Scissors,
  cashier: Receipt,
  reminder: Bell,
  report: ChartColumn,
  staff: UserCog,
  settings: Settings,
  audit: ScrollText,
};

const GROUP_TOUR: Record<string, string> = {
  Operasional: "operasional",
  Klinis: "klinis",
  Keuangan: "keuangan",
  Sistem: "sistem",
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

export function AppSidebar({
  role,
  name,
  demo = false,
  counts = {},
  onNavigate,
}: {
  role: StaffRole;
  name: string;
  demo?: boolean;
  counts?: Record<string, number>;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const groups = visibleNav(role);

  return (
    <div className="bg-sidebar text-sidebar-foreground flex h-full flex-col">
      <Link
        href="/admin"
        onClick={onNavigate}
        data-tour="beranda"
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
          <div key={group.title} data-tour={GROUP_TOUR[group.title]}>
            <p className="text-sidebar-foreground/55 px-3 pb-1.5 text-[11px] font-medium tracking-wider uppercase">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon];
                const itemKey = item.href ?? item.label;
                const active = item.href
                  ? item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`)
                  : false;
                const childActive =
                  item.children?.some(
                    (child) =>
                      pathname === child.href ||
                      pathname.startsWith(`${child.href}/`),
                  ) ?? false;
                const open = expanded[itemKey] ?? childActive;
                const parentActive = item.href
                  ? item.children
                    ? pathname === item.href
                    : active
                  : childActive;
                const submenuId = `submenu-${itemKey.replace(/\//g, "-")}`;

                if (item.soon) {
                  return (
                    <li key={itemKey}>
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

                if (item.children) {
                  const toggle = () =>
                    setExpanded((prev) => ({
                      ...prev,
                      [itemKey]: !open,
                    }));

                  return (
                    <li key={itemKey}>
                      {item.href ? (
                        <div
                          data-tour={`nav:${itemKey}`}
                          className={cn(
                            "flex items-center rounded-lg transition-colors",
                            parentActive
                              ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                              : "text-sidebar-foreground/85 hover:bg-sidebar-accent/50 hover:text-white",
                          )}
                        >
                          <Link
                            href={item.href}
                            onClick={onNavigate}
                            aria-current={parentActive ? "page" : undefined}
                            className="flex h-10 min-w-0 flex-1 items-center gap-3 px-3 text-sm"
                          >
                            <Icon className="size-[18px] shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </Link>
                          <button
                            type="button"
                            onClick={toggle}
                            aria-expanded={open}
                            aria-controls={submenuId}
                            aria-label={`${open ? "Tutup" : "Buka"} submenu ${item.label}`}
                            className="hover:bg-sidebar-accent/60 mr-1 grid size-8 shrink-0 place-items-center rounded-md"
                          >
                            <ChevronDown
                              className={cn(
                                "size-4 transition-transform",
                                open && "rotate-180",
                              )}
                            />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={toggle}
                          aria-expanded={open}
                          aria-controls={submenuId}
                          aria-label={`${open ? "Tutup" : "Buka"} submenu ${item.label}`}
                          data-tour={`nav:${itemKey}`}
                          className={cn(
                            "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                            parentActive
                              ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                              : "text-sidebar-foreground/85 hover:bg-sidebar-accent/50 hover:text-white",
                          )}
                        >
                          <Icon className="size-[18px] shrink-0" />
                          <span className="flex-1 truncate text-left">
                            {item.label}
                          </span>
                          <ChevronDown
                            className={cn(
                              "size-4 shrink-0 transition-transform",
                              open && "rotate-180",
                            )}
                          />
                        </button>
                      )}
                      {open && (
                        <ul
                          id={submenuId}
                          className="border-sidebar-border mt-0.5 ml-6 space-y-0.5 border-l pl-2"
                        >
                          {item.children.map((child) => {
                            const isActive =
                              pathname === child.href ||
                              pathname.startsWith(`${child.href}/`);
                            return (
                              <li key={child.href}>
                                <Link
                                  href={child.href}
                                  onClick={onNavigate}
                                  data-tour={`nav:${child.href}`}
                                  aria-current={
                                    isActive ? "page" : undefined
                                  }
                                  className={cn(
                                    "flex h-9 items-center rounded-lg px-3 text-sm transition-colors",
                                    isActive
                                      ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                                      : "text-sidebar-foreground/75 hover:bg-sidebar-accent/50 hover:text-white",
                                  )}
                                >
                                  {child.label}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                }

                if (!item.href) return null;

                return (
                  <li key={itemKey}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      data-tour={`nav:${itemKey}`}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          : "text-sidebar-foreground/85 hover:bg-sidebar-accent/50 hover:text-white",
                      )}
                    >
                      <Icon className="size-[18px]" />
                      <span className="flex-1">{item.label}</span>
                      {counts[item.href] > 0 && (
                        <span className="bg-sidebar-primary text-sidebar-primary-foreground min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-bold tabular-nums">
                          {counts[item.href]}
                        </span>
                      )}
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
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(new Event(TOUR_EVENT));
              onNavigate?.();
            }}
            aria-label="Putar tur aplikasi"
            title="Putar tur aplikasi"
            className="text-sidebar-foreground/70 hover:bg-sidebar-accent/60 grid size-9 place-items-center rounded-lg hover:text-white"
          >
            <CircleHelp className="size-[18px]" />
          </button>
          <form method="post" action="/auth/keluar">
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
