import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireStaff } from "@/lib/auth/session";
import { listPendingInviteIds, listStaff } from "@/lib/db/staff";
import { PegawaiList } from "./pegawai-list";

export const instant = false;

export default async function PegawaiPage() {
  await connection();
  const staff = await requireStaff();
  if (!["admin"].includes(staff.role)) redirect("/admin");

  const [rows, pending] = await Promise.all([listStaff(), listPendingInviteIds()]);
  return <PegawaiList initial={rows} pendingIds={[...pending]} selfId={staff.id} />;
}
