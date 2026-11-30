import type { LucideIcon } from "lucide-react";

export type StaffRole = "admin" | "receptionist" | "vet" | "paramedic";

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  admin: "Admin",
  receptionist: "Resepsionis",
  vet: "Dokter hewan",
  paramedic: "Paramedis",
};

export type NavIcon =
  | "dashboard"
  | "calendar"
  | "queue"
  | "patients"
  | "exam"
  | "medical"
  | "pharmacy"
  | "vaccine"
  | "boarding"
  | "grooming"
  | "cashier"
  | "reminder"
  | "report"
  | "staff"
  | "settings"
  | "audit";

export type NavChild = {
  href: string;
  label: string;
};

export type NavItem = {
  /** Kosong berarti item hanya toggle submenu, bukan tautan. */
  href?: string;
  label: string;
  icon: NavIcon;
  roles: readonly StaffRole[];
  /** Belum diimplementasikan — ditandai di UI, tidak bisa diklik. */
  soon?: boolean;
  /** Submenu satu level. Tanpa href, item induk hanya membuka submenu. */
  children?: readonly NavChild[];
};

export type NavLink = { href: string; label: string };

export type NavGroup = {
  title: string;
  items: readonly NavItem[];
};

const ALL_STAFF: readonly StaffRole[] = [
  "admin",
  "receptionist",
  "vet",
  "paramedic",
];

const MANAGEMENT: readonly StaffRole[] = ["admin"];

export const ADMIN_NAV: readonly NavGroup[] = [
  {
    title: "Operasional",
    items: [
      { href: "/admin", label: "Beranda", icon: "dashboard", roles: ALL_STAFF },
      { href: "/admin/jadwal", label: "Jadwal", icon: "calendar", roles: ALL_STAFF },
      { href: "/admin/antrean", label: "Antrean", icon: "queue", roles: ALL_STAFF },
      {
        label: "Pasien",
        icon: "patients",
        roles: ALL_STAFF,
        children: [
          { href: "/admin/pasien/klien", label: "Klien" },
          { href: "/admin/pasien/hewan", label: "Hewan" },
        ],
      },
    ],
  },
  {
    title: "Klinis",
    items: [
      {
        href: "/admin/pemeriksaan",
        label: "Pemeriksaan",
        icon: "exam",
        roles: ["admin", "vet", "paramedic"],
      },
      {
        href: "/admin/medis",
        label: "Rekam medis",
        icon: "medical",
        roles: ["admin", "vet", "paramedic"],
      },
      {
        href: "/admin/farmasi",
        label: "Farmasi",
        icon: "pharmacy",
        roles: ["vet", "paramedic", "admin"],
      },
      {
        href: "/admin/vaksinasi",
        label: "Vaksinasi",
        icon: "vaccine",
        roles: ["vet", "paramedic", "receptionist", "admin"],
      },
      { href: "/admin/rawat-inap", label: "Rawat inap", icon: "boarding", roles: ALL_STAFF },
      {
        href: "/admin/grooming",
        label: "Grooming",
        icon: "grooming",
        roles: ["receptionist", "paramedic", "admin"],
      },
    ],
  },
  {
    title: "Keuangan",
    items: [
      {
        href: "/admin/kasir",
        label: "Kasir",
        icon: "cashier",
        roles: ["receptionist", "admin"],
      },
      {
        href: "/admin/laporan",
        label: "Laporan",
        icon: "report",
        roles: MANAGEMENT,
      },
    ],
  },
  {
    title: "Sistem",
    items: [
      {
        href: "/admin/pengingat",
        label: "Pengingat",
        icon: "reminder",
        roles: ["receptionist", "admin"],
      },
      {
        href: "/admin/pegawai",
        label: "Pegawai",
        icon: "staff",
        roles: MANAGEMENT,
      },
      {
        href: "/admin/pengaturan",
        label: "Pengaturan",
        icon: "settings",
        roles: MANAGEMENT,
      },
      {
        href: "/admin/audit-log",
        label: "Audit log",
        icon: "audit",
        roles: MANAGEMENT,
      },
    ],
  },
];

/** Menu yang boleh dilihat peran tertentu. Item kosong tidak ditampilkan. */
export function visibleNav(
  role: StaffRole,
  nav: readonly NavGroup[] = ADMIN_NAV,
): NavGroup[] {
  return nav
    .map((group) => ({
      title: group.title,
      items: group.items.filter((item) => item.roles.includes(role)),
    }))
    .filter((group) => group.items.length > 0);
}

export function findNavItem(
  href: string,
  nav: readonly NavGroup[] = ADMIN_NAV,
): NavLink | undefined {
  let match: NavLink | undefined;
  for (const group of nav) {
    for (const item of group.items) {
      for (const entry of [item, ...(item.children ?? [])]) {
        const entryHref = entry.href;
        if (!entryHref) continue;
        if (href === entryHref || href.startsWith(`${entryHref}/`)) {
          if (!match || entryHref.length > match.href.length) {
            match = { href: entryHref, label: entry.label };
          }
        }
      }
    }
  }
  return match;
}

export type IconMap = Record<NavIcon, LucideIcon>;
