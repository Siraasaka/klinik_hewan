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
  "pet.archive": "Arsipkan hewan",
  "pet_allergy.create": "Tambah alergi",
  "pet_condition.create": "Tambah kondisi",
  "visit.create": "Buat kunjungan",
  "visit.check_in": "Check-in",
  "visit.transition": "Ubah status kunjungan",
  "vitals.record": "Catat tanda vital",
  "medical_record.create": "Tulis SOAP",
  "medical_record.supersede": "Revisi SOAP",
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
  "client.signup": "Daftar akun klien",
};

const ENTITY_LABEL: Record<string, string> = {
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
