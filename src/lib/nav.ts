import type { LucideIcon } from "lucide-react";

export type StaffRole = "owner" | "admin" | "receptionist" | "vet" | "paramedic";

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  owner: "Owner",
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
  | "medical"
  | "pharmacy"
  | "vaccine"
  | "boarding"
  | "grooming"
  | "cashier"
  | "reminder"
  | "report"
  | "settings";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  roles: readonly StaffRole[];
  /** Belum diimplementasikan — ditandai di UI, tidak bisa diklik. */
  soon?: boolean;
};

export type NavGroup = {
  title: string;
  items: readonly NavItem[];
};

const ALL_STAFF: readonly StaffRole[] = [
  "owner",
  "admin",
  "receptionist",
  "vet",
  "paramedic",
];

const MANAGEMENT: readonly StaffRole[] = ["owner", "admin"];

export const ADMIN_NAV: readonly NavGroup[] = [
  {
    title: "Operasional",
    items: [
      { href: "/admin", label: "Beranda", icon: "dashboard", roles: ALL_STAFF },
      { href: "/admin/jadwal", label: "Jadwal", icon: "calendar", roles: ALL_STAFF, soon: true },
      { href: "/admin/antrean", label: "Antrean", icon: "queue", roles: ALL_STAFF },
      { href: "/admin/pasien", label: "Pasien", icon: "patients", roles: ALL_STAFF },
    ],
  },
  {
    title: "Klinis",
    items: [
      {
        href: "/admin/medis",
        label: "Rekam medis",
        icon: "medical",
        roles: ["vet", "paramedic", "owner", "admin"],
      },
      {
        href: "/admin/farmasi",
        label: "Farmasi",
        icon: "pharmacy",
        roles: ["vet", "paramedic", "owner", "admin"],
        soon: true,
      },
      {
        href: "/admin/vaksinasi",
        label: "Vaksinasi",
        icon: "vaccine",
        roles: ["vet", "paramedic", "receptionist", "owner", "admin"],
        soon: true,
      },
      { href: "/admin/rawat-inap", label: "Rawat inap", icon: "boarding", roles: ALL_STAFF, soon: true },
      {
        href: "/admin/grooming",
        label: "Grooming",
        icon: "grooming",
        roles: ["receptionist", "paramedic", "owner", "admin"],
        soon: true,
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
        roles: ["receptionist", "owner", "admin"],
      },
      {
        href: "/admin/laporan",
        label: "Laporan",
        icon: "report",
        roles: MANAGEMENT,
        soon: true,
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
        roles: ["receptionist", "owner", "admin"],
        soon: true,
      },
      {
        href: "/admin/pengaturan",
        label: "Pengaturan",
        icon: "settings",
        roles: MANAGEMENT,
        soon: true,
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
): NavItem | undefined {
  for (const group of nav) {
    const item = group.items.find((entry) => entry.href === href);
    if (item) return item;
  }
  return undefined;
}

export type IconMap = Record<NavIcon, LucideIcon>;
