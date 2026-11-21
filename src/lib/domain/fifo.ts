/**
 * Alokasi stok FIFO berdasarkan tanggal kedaluwarsa.
 *
 * ATURAN: stok tidak pernah diubah langsung. Pemanggil membuat entri
 * `stock_movements` dari hasil alokasi ini.
 */

export type StockBatch = {
  id: string;
  /** ISO date (YYYY-MM-DD). */
  expiryDate: string;
  quantity: number;
  /** ISO date. Dipakai sebagai tie-breaker bila kedaluwarsa sama. */
  receivedAt: string;
};

export type Allocation = {
  batchId: string;
  quantity: number;
};

export class InsufficientStockError extends Error {
  constructor(
    readonly requested: number,
    readonly available: number,
  ) {
    super(`Stok tidak cukup: diminta ${requested}, tersedia ${available}`);
    this.name = "InsufficientStockError";
  }
}

/**
 * Batch paling cepat kedaluwarsa dipakai lebih dulu.
 * Batch yang sudah kedaluwarsa pada `asOf` tidak dihitung.
 */
export function allocateFifo(
  batches: readonly StockBatch[],
  requested: number,
  asOf: string,
): Allocation[] {
  if (!Number.isInteger(requested) || requested <= 0) {
    throw new RangeError("Jumlah yang diminta harus bilangan bulat positif");
  }

  const usable = batches
    .filter((b) => b.quantity > 0 && b.expiryDate >= asOf)
    .sort((a, b) => {
      if (a.expiryDate !== b.expiryDate) return a.expiryDate < b.expiryDate ? -1 : 1;
      if (a.receivedAt !== b.receivedAt) return a.receivedAt < b.receivedAt ? -1 : 1;
      return a.id < b.id ? -1 : 1;
    });

  const available = usable.reduce((sum, b) => sum + b.quantity, 0);
  if (available < requested) throw new InsufficientStockError(requested, available);

  const allocations: Allocation[] = [];
  let remaining = requested;
  for (const batch of usable) {
    if (remaining === 0) break;
    const take = Math.min(batch.quantity, remaining);
    allocations.push({ batchId: batch.id, quantity: take });
    remaining -= take;
  }

  return allocations;
}

/** Batch yang kedaluwarsa dalam `days` hari ke depan — untuk peringatan admin. */
export function expiringSoon(
  batches: readonly StockBatch[],
  asOf: string,
  days: number,
): StockBatch[] {
  const limit = addDays(asOf, days);
  return batches.filter(
    (b) => b.quantity > 0 && b.expiryDate >= asOf && b.expiryDate <= limit,
  );
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
