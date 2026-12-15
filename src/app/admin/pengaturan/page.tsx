import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireStaff } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { listNotificationTemplates, listServicesWithPrices } from "@/lib/db/services";
import { getClinicProfile } from "@/lib/db/clinic";
import { LayananTab } from "./layanan-tab";
import { WarnaLayanan } from "./warna-layanan";
import { InstruksiBayar } from "./instruksi-bayar";
import { getClinicSettings } from "@/lib/db/billing";
import { getServiceColors } from "@/lib/db/agenda";
import { ProfilForm } from "./profil-form";
import { TemplateTab } from "./template-tab";

export const instant = false;

const TABS = [
  { key: "profil", label: "Profil" },
  { key: "layanan", label: "Layanan & tarif" },
  { key: "template", label: "Template WA" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function PengaturanPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  if (!["admin"].includes(staff.role)) redirect("/admin");

  const { tab: rawTab } = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === rawTab) ? (rawTab as TabKey) : "profil";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader title="Pengaturan" />

      <nav aria-label="Bagian pengaturan">
        <div className="bg-muted inline-flex gap-1 rounded-xl p-1">
          {TABS.map(({ key, label }) => (
            <Link
              key={key}
              href={`/admin/pengaturan?tab=${key}`}
              aria-current={tab === key ? "page" : undefined}
              className={cn(
                "flex h-9 shrink-0 items-center rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-colors",
                tab === key
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </div>
      </nav>

      {tab === "profil" && (
        <div className="space-y-4">
          <ProfilForm initial={await getClinicProfile()} />
          <InstruksiBayar initial={(await getClinicSettings())?.payment_instructions ?? ""} />
        </div>
      )}
      {tab === "layanan" && (
        <div className="space-y-4">
          <WarnaLayanan initial={await getServiceColors()} />
          <LayananTab initial={await listServicesWithPrices()} />
        </div>
      )}
      {tab === "template" && <TemplateTab initial={await listNotificationTemplates()} />}
    </div>
  );
}
