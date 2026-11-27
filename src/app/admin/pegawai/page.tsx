import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireStaff } from "@/lib/auth/session";
import { DUMMY_STAFF } from "./dummy";
import { PegawaiList } from "./pegawai-list";

export const instant = false;

export default async function PegawaiPage() {
  await connection();
  const staff = await requireStaff();
  if (!["owner", "admin"].includes(staff.role)) redirect("/admin");

  // TODO(backend): ganti DUMMY_STAFF dengan listStaff() dari src/lib/db/staff.ts.
  return <PegawaiList initial={DUMMY_STAFF} selfId={staff.id} />;
}
