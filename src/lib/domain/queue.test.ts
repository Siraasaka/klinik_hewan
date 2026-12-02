import { describe, expect, it } from "vitest";
import {
  PRIORITY_TRIGGERS,
  QueueError,
  assertPriorityRequired,
  antreanTransitions,
  availableTransitions,
  requiresPriority,
  selectActiveQueueRow,
  sortQueue,
  triageSchema,
} from "./queue";

function row(over: Partial<Parameters<typeof sortQueue>[0][number]> = {}) {
  return {
    id: "v1",
    queue_number: 1,
    queue_date: "2026-11-24",
    status: "checked_in",
    priority: false,
    chief_complaint: null,
    checked_in_at: null,
    pet_id: "p1",
    service_id: null,
    service_name: null,
    service_category: null,
    pet_name: "Milo",
    species: "kucing",
    client_name: "Budi",
    client_phone: "6281234567890",
    doctor_name: "drh. Sari",
    ...over,
  };
}

describe("queue ordering", () => {
  it("priority dulu, lalu nomor", () => {
    const sorted = sortQueue([
      row({ queue_number: 2, priority: false }),
      row({ queue_number: 1, priority: true }),
      row({ queue_number: 3, priority: true }),
    ]);
    expect(sorted.map((r) => r.queue_number)).toEqual([1, 3, 2]);
  });

  it("urut stabil untuk prioritas sama", () => {
    const sorted = sortQueue([
      row({ queue_number: 5 }),
      row({ queue_number: 1 }),
      row({ queue_number: 3 }),
    ]);
    expect(sorted.map((r) => r.queue_number)).toEqual([1, 3, 5]);
  });
});

describe("panel aktif", () => {
  it("mendahulukan yang sedang diperiksa bila triase sudah beres", () => {
    const active = selectActiveQueueRow(
      [
        row({ id: "v2", status: "triaged" }),
        row({ id: "v1", status: "in_exam" }),
        row({ id: "v3", status: "treatment" }),
      ],
      new Set(["v2"]),
    );
    expect(active?.id).toBe("v1");
  });

  it("mendahulukan pasien dipanggil yang belum diisi tanda vital", () => {
    const rows = [
      row({ id: "v1", status: "in_exam" }),
      row({ id: "v2", status: "triaged" }),
    ];
    expect(selectActiveQueueRow(rows)?.id).toBe("v2");
    expect(selectActiveQueueRow(rows, new Set(["v2"]))?.id).toBe("v1");
  });

  it("menampilkan pasien triaged bila tidak ada yang diperiksa", () => {
    const active = selectActiveQueueRow([
      row({ id: "v1", status: "checked_in" }),
      row({ id: "v2", status: "triaged" }),
    ]);
    expect(active?.id).toBe("v2");
  });

  it("kosong bila belum ada yang dipanggil", () => {
    expect(selectActiveQueueRow([row({ status: "checked_in" })])).toBeNull();
    expect(selectActiveQueueRow([])).toBeNull();
  });
});

describe("priority triggers", () => {
  it("mengenali gejala darurat", () => {
    expect(requiresPriority("anjing kejang terus")).toBe(true);
    expect(requiresPriority("sesak napas")).toBe(true);
    expect(requiresPriority("perdarahan dari hidung")).toBe(true);
    expect(requiresPriority("kotoran biasa, tidak berdarah")).toBe(false);
    expect(requiresPriority(null)).toBe(false);
  });

  it("daftar trigger tidak kosong", () => {
    expect(PRIORITY_TRIGGERS.length).toBeGreaterThan(0);
  });
});

describe("priority required", () => {
  it("menolak prioritas false untuk keluhan darurat", () => {
    expect(() => assertPriorityRequired("anjing sesak", false)).toThrow(QueueError);
  });

  it("mengizinkan prioritas true untuk keluhan biasa", () => {
    expect(() => assertPriorityRequired("gatal-gatal", true)).not.toThrow();
  });
});

describe("available transitions per role", () => {
  it("resepsionis boleh memanggil, tidak memeriksa", () => {
    const transitions = availableTransitions("checked_in", "receptionist", false);
    expect(transitions).toContain("triaged");
    expect(transitions).not.toContain("in_exam");
  });

  it("dokter boleh memeriksa pasien darurat", () => {
    expect(availableTransitions("checked_in", "vet", true)).toContain("in_exam");
    expect(availableTransitions("completed", "vet", false)).toHaveLength(0);
  });

  it("transisi ilegal tidak pernah ditawarkan", () => {
    expect(availableTransitions("booked", "admin", false)).not.toContain("in_exam");
  });
});

describe("transisi antrean", () => {
  it("memanggil tetap di antrean, pemeriksaan/tindakan pindah", () => {
    expect(antreanTransitions("checked_in", "vet", false)).toEqual(["triaged"]);
    expect(antreanTransitions("triaged", "vet", false)).toEqual([]);
    expect(antreanTransitions("in_exam", "vet", false)).toEqual(["awaiting_payment"]);
    expect(antreanTransitions("treatment", "vet", false)).toEqual(["awaiting_payment"]);
  });

  it("lompat darurat checked_in → in_exam tetap ada", () => {
    expect(antreanTransitions("checked_in", "vet", true)).toContain("in_exam");
  });

  it("menghormati peran: batal tetap untuk resepsionis", () => {
    expect(antreanTransitions("checked_in", "receptionist", false)).toEqual([
      "triaged",
      "cancelled",
    ]);
    expect(antreanTransitions("in_exam", "admin", false)).toEqual([
      "awaiting_payment",
      "cancelled",
    ]);
  });
});

describe("triage schema", () => {
  it("menerima tanda vital valid", () => {
    const parsed = triageSchema.safeParse({
      temperature_c: "38,5",
      heart_rate: "120",
      respiratory_rate: "30",
      weight_kg: "4.2",
      body_condition_score: "5",
      mucous_membrane: "pinker",
      capillary_refill_time: "1.5",
      pain_score: "2",
      notes: "Tenang",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.temperature_c).toBe(38.5);
      expect(parsed.data.weight_kg).toBe(4.2);
    }
  });

  it("menolak suhu di luar rentang", () => {
    const parsed = triageSchema.safeParse({
      temperature_c: "10",
      heart_rate: "120",
      respiratory_rate: "30",
      weight_kg: "4.2",
      body_condition_score: "5",
      mucous_membrane: null,
      capillary_refill_time: null,
      pain_score: null,
      notes: null,
    });
    expect(parsed.success).toBe(false);
  });

  it("mengizinkan kolom opsional null", () => {
    const parsed = triageSchema.safeParse({
      temperature_c: "38",
      heart_rate: "120",
      respiratory_rate: "30",
      weight_kg: "4.2",
      body_condition_score: "5",
      mucous_membrane: "",
      capillary_refill_time: "",
      pain_score: "",
      notes: "",
    });
    expect(parsed.success).toBe(true);
  });
});