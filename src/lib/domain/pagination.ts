export const PAGE_SIZE = 20;

/** `?page=` yang tidak valid atau melewati batas dikembalikan ke halaman yang aman. */
export function parsePage(value: string | undefined, totalPages: number): number {
  const parsed = Number.parseInt(value ?? "1", 10);
  const last = Math.max(totalPages, 1);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, last);
}

/**
 * Nomor halaman yang ditampilkan: selalu halaman pertama & terakhir, tetangga
 * halaman aktif, dan elipsis bila ada lompatan.
 */
export function pageWindow(
  current: number,
  totalPages: number,
): (number | "ellipsis")[] {
  const total = Math.max(totalPages, 1);
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const pages = new Set<number>([1, total, current]);
  if (current > 1) pages.add(current - 1);
  if (current < total) pages.add(current + 1);
  if (current <= 3) pages.add(2);
  if (current >= total - 2) pages.add(total - 1);

  const sorted = [...pages].sort((a, b) => a - b);
  const result: (number | "ellipsis")[] = [];
  for (const page of sorted) {
    const previous = result[result.length - 1];
    if (typeof previous === "number" && page - previous > 1) result.push("ellipsis");
    result.push(page);
  }
  return result;
}
