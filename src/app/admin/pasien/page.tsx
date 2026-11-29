import { redirect } from "next/navigation";

/** Pasien bukan halaman; menu ini hanya toggle Klien/Hewan. */
export default function PasienPage() {
  redirect("/admin/pasien/klien");
}
