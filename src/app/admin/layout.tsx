import { redirect } from "next/navigation";
import { AdminTopbar } from "@/components/admin-topbar";
import { AppSidebar } from "@/components/app-sidebar";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/client";

// Dashboard bersifat per-pengguna dan tidak pernah statis.
export const instant = false;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const configured = isSupabaseConfigured();
  const session = await getSession();

  if (configured && !session?.staff) {
    redirect("/masuk?next=/admin");
  }

  const role = session?.staff?.role ?? "owner";
  const name = session?.staff?.full_name ?? "Mode demo";

  return (
    <div className="flex min-h-dvh">
      <aside className="bg-sidebar hidden w-64 shrink-0 border-r lg:block">
        <div className="sticky top-0 h-dvh">
          <AppSidebar role={role} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar role={role} name={name} demo={!configured} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
