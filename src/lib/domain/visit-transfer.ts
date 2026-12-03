/**
 * Pindah kunjungan layanan non-klinis ke modulnya (grooming, vaksinasi,
 * rawat inap/penitipan). Domain murni — tanpa I/O.
 *
 * Kunjungan hanya boleh dipindah/ditutup bila masih "mentah": belum ada tanda
 * vital, SOAP, invoice, atau resep. Kunjungan yang sudah dilayani klinis harus
 * diselesaikan seperti biasa, bukan dipindah.
 */

import type { ServiceCategory } from "./service";
import { assertTransition, type VisitStatus } from "./visit-status";

export class VisitTransferError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VisitTransferError";
  }
}

export type ServiceModule = {
  path: string;
  label: string;
  /** Jenis hunian untuk modul rawat inap. */
  boardingKind?: "inap" | "penitipan";
};

const NON_CLINICAL: Partial<Record<ServiceCategory, ServiceModule>> = {
  grooming: { path: "/admin/grooming", label: "Grooming" },
  vaksin: { path: "/admin/vaksinasi", label: "Vaksinasi" },
  rawat_inap: { path: "/admin/rawat-inap", label: "Rawat inap", boardingKind: "inap" },
  penitipan: { path: "/admin/rawat-inap", label: "Penitipan", boardingKind: "penitipan" },
};

/** Modul tujuan untuk layanan non-klinis; null berarti layanan klinis. */
export function serviceModule(category: string | null | undefined): ServiceModule | null {
  if (!category) return null;
  return NON_CLINICAL[category as ServiceCategory] ?? null;
}

/** Layanan tanpa kategori dianggap klinis (perilaku lama). */
export function isClinicalService(category: string | null | undefined): boolean {
  return serviceModule(category) === null;
}

/** true bila kategori layanan mengarah ke modul yang sama. */
export function matchesModule(category: string | null | undefined, module: ServiceModule): boolean {
  const target = serviceModule(category);
  return !!target && target.path === module.path && target.boardingKind === module.boardingKind;
}

/** Isi klinis yang membuat kunjungan tidak boleh dipindah. */
export type VisitContent = {
  vitals: number;
  medicalRecords: number;
  invoices: number;
  prescriptions: number;
};

const CONTENT_LABEL: Record<keyof VisitContent, string> = {
  vitals: "tanda vital",
  medicalRecords: "rekam medis",
  invoices: "invoice",
  prescriptions: "resep",
};

export function assertVisitUntouched(content: VisitContent): void {
  const filled = (Object.keys(CONTENT_LABEL) as (keyof VisitContent)[]).filter(
    (key) => content[key] > 0,
  );
  if (filled.length > 0) {
    throw new VisitTransferError(
      `Kunjungan sudah punya ${filled.map((key) => CONTENT_LABEL[key]).join(", ")}. ` +
        "Selesaikan lewat jalur klinis, bukan pindah modul.",
    );
  }
}

/** Guard pindah: status masih di antrean awal dan belum ada isi klinis. */
export function assertTransferAllowed(status: VisitStatus, content: VisitContent): void {
  if (status !== "checked_in") {
    throw new VisitTransferError(
      "Kunjungan sudah diproses (bukan lagi menunggu), tidak bisa dipindah.",
    );
  }
  assertVisitUntouched(content);
}

/**
 * Guard modul selesai: kunjungan mentah pindah ke Kasir tanpa melewati
 * triase/pemeriksaan. Transisi ini sengaja tidak muncul di tombol antrean.
 */
export function assertTransferCompletion(status: VisitStatus): void {
  if (status !== "checked_in") {
    throw new VisitTransferError(
      "Kunjungan sudah diproses; tidak bisa ditutup dari modul non-klinis.",
    );
  }
  assertTransition(status, "awaiting_payment", { transferred: true });
}

export function transferReason(module: ServiceModule): string {
  return `Dipindahkan ke modul ${module.label}`;
}

const TRANSFER_PREFIX = "Dipindahkan ke modul ";

/** true bila kunjungan ditutup karena dipindah ke modul lain. */
export function isTransferred(reason: string | null | undefined): boolean {
  return !!reason?.startsWith(TRANSFER_PREFIX);
}

/** URL modul tujuan dengan kunjungan/hewan/layanan sudah terisi. */
export function transferHref(
  module: ServiceModule,
  params: { visitId: string; petId: string; serviceId: string | null },
): string {
  const search = new URLSearchParams({ visit_id: params.visitId, pet_id: params.petId });
  if (params.serviceId) search.set("service_id", params.serviceId);
  if (module.boardingKind) search.set("kind", module.boardingKind);
  return `${module.path}?${search.toString()}`;
}

/**
 * Prefill program vaksin dari nama layanan (mis. "Vaksin F4" →
 * "Vaksin F4 (Feline)"). Nama program layanan selalu awalan nama program
 * pada data seed; bila tidak cocok, staf memilih manual.
 */
export function matchVaccineProgram<T extends { name: string }>(
  serviceName: string | null | undefined,
  programs: readonly T[],
): T | null {
  const needle = serviceName?.trim().toLowerCase();
  if (!needle) return null;
  return programs.find((program) => program.name.trim().toLowerCase().startsWith(needle)) ?? null;
}
