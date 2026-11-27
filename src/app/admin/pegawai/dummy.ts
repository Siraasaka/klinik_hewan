/**
 * DATA CONTOH untuk UI Pegawai (belum tersambung ke database).
 * Bentuk mengikuti tabel `staff` + kolom `email` (spec §4.1).
 */
import type { StaffRole } from "@/lib/nav";

export type StaffRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: StaffRole;
  title: string | null;
  active: boolean;
  created_at: string;
};

export const DUMMY_STAFF: StaffRow[] = [
  { id: "u-owner", full_name: "Rina Kusuma", email: "admin@klinik.test", phone: "081200000001", role: "admin", title: null, active: true, created_at: "2026-01-05" },
  { id: "u-vet1", full_name: "Andi Pratama", email: "dokter@klinik.test", phone: "081200000002", role: "vet", title: "drh.", active: true, created_at: "2026-01-05" },
  { id: "u-vet2", full_name: "Sari Wulandari", email: "sari@klinik.test", phone: "081200000003", role: "vet", title: "drh.", active: true, created_at: "2026-03-12" },
  { id: "u-rec", full_name: "Dewi Lestari", email: "resepsi@klinik.test", phone: "081200000004", role: "receptionist", title: null, active: true, created_at: "2026-01-05" },
  { id: "u-para", full_name: "Joko Santoso", email: "paramedis@klinik.test", phone: "081200000005", role: "paramedic", title: null, active: true, created_at: "2026-02-20" },
  { id: "u-old", full_name: "Bayu Saputra", email: "bayu@klinik.test", phone: "081200000006", role: "receptionist", title: null, active: false, created_at: "2026-01-10" },
];
