import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminTopbar } from "@/components/admin-topbar";
import { AppSidebar } from "@/components/app-sidebar";
import { StaffTour } from "@/components/staff-tour";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/client";

// Dashboard bersifat per-pengguna dan tidak pernah statis.
export const instant = false;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Sesi selalu per-permintaan; jangan biarkan Supabase membaca waktu saat
  // prerender (Next 16 memperingatkan Date.now() di jalur ini).
  await connection();
  const configured = isSupabaseConfigured();
  const session = await getSession();

  // Belum login → halaman masuk. Sudah login tetapi bukan staf (mis. akun
  // klien) → portal klien. Tanpa cabang kedua, klien akan terlempar bolak-balik
  // antara /admin dan /masuk (proxy mengarahkan user login dari /masuk ke
  // /admin, layout ini mengembalikannya ke /masuk) sampai browser time out.
  if (configured && !session) redirect("/masuk?next=/admin");
  if (configured && session && !session.staff) redirect("/portal");

  const role = session?.staff?.role ?? "admin";
  const name = session?.staff?.full_name ?? "Mode demo";

  return (
    <div className="flex min-h-dvh">
      <aside className="bg-sidebar hidden w-68 shrink-0 md:block print:hidden">
        <div className="sticky top-0 h-dvh">
          <AppSidebar role={role} name={name} demo={!configured} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="print:hidden">
          <AdminTopbar role={role} name={name} demo={!configured} />
        </div>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8 print:p-0">{children}</main>
      </div>

      <StaffTour userId={session?.userId ?? "demo"} role={role} />
    </div>
  );
}
