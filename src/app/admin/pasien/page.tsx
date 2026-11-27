import { redirect } from "next/navigation";

/** Pasien bukan halaman; menu ini hanya toggle Pemilik/Hewan. */
export default function PasienPage() {
  redirect("/admin/pasien/pemilik");
}
