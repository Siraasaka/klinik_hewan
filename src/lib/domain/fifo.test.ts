import { describe, expect, it } from "vitest";
import { allocateFifo, expiringSoon, InsufficientStockError } from "./fifo";

const AS_OF = "2026-11-20";

describe("allocateFifo", () => {
  it("memakai batch yang paling cepat kedaluwarsa lebih dulu", () => {
    const allocations = allocateFifo(
      [
        { id: "b-late", expiryDate: "2027-06-01", quantity: 100, receivedAt: "2026-01-01" },
        { id: "b-soon", expiryDate: "2026-12-01", quantity: 10, receivedAt: "2026-10-01" },
        { id: "b-mid", expiryDate: "2027-02-01", quantity: 10, receivedAt: "2026-05-01" },
      ],
      15,
      AS_OF,
    );

    expect(allocations).toEqual([
      { batchId: "b-soon", quantity: 10 },
      { batchId: "b-mid", quantity: 5 },
    ]);
  });

  it("mengabaikan batch yang sudah kedaluwarsa", () => {
    const allocations = allocateFifo(
      [
        { id: "expired", expiryDate: "2026-11-19", quantity: 50, receivedAt: "2025-01-01" },
        { id: "ok", expiryDate: "2027-01-01", quantity: 5, receivedAt: "2026-10-01" },
      ],
      5,
      AS_OF,
    );
    expect(allocations).toEqual([{ batchId: "ok", quantity: 5 }]);
  });

  it("melempar bila stok tidak cukup", () => {
    expect(() =>
      allocateFifo(
        [{ id: "a", expiryDate: "2027-01-01", quantity: 3, receivedAt: "2026-10-01" }],
        5,
        AS_OF,
      ),
    ).toThrow(InsufficientStockError);
  });

  it("menolak jumlah yang bukan bilangan bulat positif", () => {
    expect(() => allocateFifo([], 0, AS_OF)).toThrow(RangeError);
    expect(() => allocateFifo([], 1.5, AS_OF)).toThrow(RangeError);
  });

  it("memecah satu permintaan ke beberapa batch", () => {
    const allocations = allocateFifo(
      [
        { id: "a", expiryDate: "2026-12-01", quantity: 4, receivedAt: "2026-10-01" },
        { id: "b", expiryDate: "2026-12-02", quantity: 4, receivedAt: "2026-10-02" },
      ],
      6,
      AS_OF,
    );
    expect(allocations).toEqual([
      { batchId: "a", quantity: 4 },
      { batchId: "b", quantity: 2 },
    ]);
  });
});

describe("expiringSoon", () => {
  it("menemukan batch yang kedaluwarsa dalam 30 hari", () => {
    const soon = expiringSoon(
      [
        { id: "a", expiryDate: "2026-11-30", quantity: 2, receivedAt: "2026-01-01" },
        { id: "b", expiryDate: "2027-06-01", quantity: 2, receivedAt: "2026-01-01" },
        { id: "c", expiryDate: "2026-11-01", quantity: 2, receivedAt: "2026-01-01" },
      ],
      AS_OF,
      30,
    );
    expect(soon.map((b) => b.id)).toEqual(["a"]);
  });
});
