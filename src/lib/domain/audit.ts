import { STAFF_ROLE_LABEL, type StaffRole } from "@/lib/nav";

/** Label aksi audit untuk ditampilkan di tabel; kode tak dikenal tetap apa adanya. */
const ACTION_LABEL: Record<string, string> = {
  // owner.* = riwayat sebelum migrasi 0054 (owners → clients).
  "owner.create": "Tambah klien",
  "owner.update": "Ubah klien",
  "owner.archive": "Arsipkan klien",
  "owner.link_portal": "Tautkan portal",
  "client.create": "Tambah klien",
  "client.update": "Ubah klien",
  "client.archive": "Arsipkan klien",
  "client.link_portal": "Tautkan portal",
  "client.self_update": "Klien ubah data diri",
  "client.photo_update": "Ubah foto klien",
  "auth.login": "Masuk",
  "auth.login_failed": "Login gagal",
  "pet.self_create": "Klien tambah hewan",
  "service.create": "Tambah layanan",
  "service.update": "Ubah layanan",
  "service.activate": "Aktifkan layanan",
  "service.deactivate": "Nonaktifkan layanan",
  "service.price": "Ubah tarif",
  "notification_template.update": "Ubah template WA",
  "clinic_settings.update": "Ubah profil klinik",
  "notification.requeue": "Kirim ulang pesan",
  "notification.run_daily": "Jalankan pengingat",
  "staff.create": "Undang pegawai",
  "staff.update": "Ubah pegawai",
  "staff.role_change": "Ubah peran pegawai",
  "staff.activate": "Aktifkan pegawai",
  "staff.deactivate": "Nonaktifkan pegawai",
  "staff.password_reset": "Kirim email ubah sandi pegawai",
  "staff.reinvite": "Kirim ulang undangan",
  "pet.create": "Tambah hewan",
  "pet.update": "Ubah hewan",
  "pet.photo_update": "Ubah foto hewan",
  "pet.archive": "Arsipkan hewan",
  "pet_allergy.create": "Tambah alergi",
  "pet_condition.create": "Tambah kondisi",
  "visit.create": "Buat kunjungan",
  "visit.check_in": "Check-in",
  "visit.transition": "Ubah status kunjungan",
  "visit.transfer": "Pindah modul kunjungan",
  "vitals.record": "Catat tanda vital",
  "medical_record.create": "Tulis SOAP",
  "medical_record.supersede": "Revisi SOAP",
  "medical_record.amend": "Ubah rekam medis",
  "medical_record.archive": "Arsipkan rekam medis",
  "medical_record.restore": "Pulihkan rekam medis",
  "diagnosis.create": "Tambah diagnosis",
  "treatment.create": "Tambah tindakan",
  "prescription.create": "Buat resep",
  "prescription_item.create": "Tambah item resep",
  "prescription_item.approve": "Setujui dosis",
  "prescription.finalize": "Finalkan resep",
  "prescription.dispense": "Serahkan obat",
  "stock.receive": "Terima stok",
  "stock.adjust": "Sesuaikan stok",
  "drug.min_stock": "Ubah stok minimum",
  "vaccination.create": "Catat vaksinasi",
  "schedule.create": "Tambah jadwal",
  "schedule.toggle": "Aktifkan/nonaktifkan jadwal",
  "time_off.create": "Tambah cuti",
  "time_off.delete": "Hapus cuti",
  "booking.decide": "Putuskan booking",
  "invoice.create": "Buat invoice",
  "invoice.item_add": "Tambah item invoice",
  "invoice.item_update": "Ubah item invoice",
  "invoice.item_relabel": "Ubah nama item invoice",
  "invoice.item_remove": "Hapus item invoice",
  "invoice.void": "Batalkan invoice",
  "payment.create": "Catat pembayaran",
  "boarding.create": "Tambah rawat inap",
  "boarding.daily_note.create": "Tambah catatan harian",
  "boarding.discharge": "Pulangkan hewan",
  "kennel.create": "Tambah kandang",
  "kennel.update": "Ubah kandang",
  "grooming.create": "Buat grooming",
  "grooming.status": "Ubah status grooming",
  "report.revenue.view": "Lihat laporan pendapatan",
  "report.revenue.export_pdf": "Ekspor laporan PDF",
  "report.revenue.export": "Ekspor laporan CSV",
  "client.signup": "Daftar akun klien",
  "audit.purge": "Hapus otomatis audit log",
  "audit.export_csv": "Unduh audit log CSV",
};

const ENTITY_LABEL: Record<string, string> = {
  auth: "Autentikasi",
  owners: "Klien",
  clients: "Klien",
  services: "Layanan",
  notification_templates: "Template WA",
  notification_outbox: "Pengingat",
  clinic_settings: "Profil klinik",
  staff: "Pegawai",
  pets: "Hewan",
  pet_allergies: "Alergi",
  pet_conditions: "Kondisi",
  visits: "Kunjungan",
  vitals: "Tanda vital",
  medical_records: "Rekam medis",
  diagnoses: "Diagnosis",
  treatments: "Tindakan",
  prescriptions: "Resep",
  prescription_items: "Item resep",
  drugs: "Obat",
  drug_batches: "Batch obat",
  stock_movements: "Stok",
  vaccinations: "Vaksinasi",
  doctor_schedules: "Jadwal dokter",
  staff_time_off: "Cuti",
  booking_requests: "Booking",
  invoices: "Invoice",
  invoice_items: "Item invoice",
  payments: "Pembayaran",
  boarding_stays: "Rawat inap",
  boarding_logs: "Catatan harian",
  kennels: "Kandang",
  grooming_bookings: "Grooming",
  audit_logs: "Audit log",
};

export function auditActionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action;
}

export function auditEntityLabel(entityType: string): string {
  return ENTITY_LABEL[entityType] ?? entityType;
}

/** Nama pelaku; baris sistem (actor kosong) tetap terbaca. */
export function auditActorLabel(
  fullName: string | null | undefined,
  role: string | null | undefined,
): string {
  if (fullName) return fullName;
  if (!role) return "Sistem";
  if (role === "client") return "Klien";
  return STAFF_ROLE_LABEL[role as StaffRole] ?? role;
}

/** Peringatan muncul sekian hari sebelum audit log dihapus (tanggal 1). */
export const AUDIT_PURGE_WARN_DAYS = 5;

const MONTH_LABEL = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_LABEL = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", timeZone: "UTC" });

/**
 * Pengingat hapus otomatis: audit log bulan berjalan dihapus pada tanggal 1
 * bulan berikutnya (pg_cron `purge-audit-logs`). `today` = tanggal WIB
 * `YYYY-MM-DD`. `null` bila masih lebih dari `AUDIT_PURGE_WARN_DAYS` hari.
 */
export function auditPurgeNotice(
  today: string,
): { daysLeft: number; monthLabel: string; purgeLabel: string } | null {
  const [year, month, day] = today.split("-").map(Number);
  const purge = Date.UTC(year, month, 1);
  const daysLeft = Math.round((purge - Date.UTC(year, month - 1, day)) / 86_400_000);
  if (daysLeft > AUDIT_PURGE_WARN_DAYS) return null;
  return {
    daysLeft,
    monthLabel: MONTH_LABEL.format(Date.UTC(year, month - 1, 1)),
    purgeLabel: DAY_LABEL.format(purge),
  };
}

const CSV_SPECIAL = /[",;\r\n]/;

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return CSV_SPECIAL.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV dengan BOM agar Excel membaca UTF-8 dengan benar. */
export function toCsv(header: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return "﻿" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
