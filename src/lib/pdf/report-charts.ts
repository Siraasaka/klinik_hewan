/**
 * Matematika murni untuk grafik PDF. Dipisah dari route supaya bisa diuji
 * tanpa membuat PDF.
 */

export type Point = { x: number; y: number };
export type Arc = { start: number; end: number };

/** Sudut tiap potongan donut (radian), searah jarum jam dari pukul 12. */
export function donutArcs(values: readonly number[]): Arc[] {
  const total = values.reduce((sum, value) => sum + Math.max(value, 0), 0);
  if (total <= 0) return [];
  let cursor = 0;
  return values.map((value) => {
    const start = cursor;
    cursor += (Math.max(value, 0) / total) * Math.PI * 2;
    return { start, end: cursor };
  });
}

/** Titik poligon potongan donut: pusat lalu busur. (0 = atas, searah jarum jam). */
export function arcPolygon(
  cx: number,
  cy: number,
  radius: number,
  arc: Arc,
  steps: number = 48,
): Point[] {
  const points: Point[] = [{ x: cx, y: cy }];
  for (let index = 0; index <= steps; index += 1) {
    const angle = arc.start + (arc.end - arc.start) * (index / steps);
    points.push({ x: cx + radius * Math.sin(angle), y: cy + radius * Math.cos(angle) });
  }
  return points;
}

/** Skala sumbu Y bulat: 0, 500 rb, 1 jt, … dengan puncak ≥ nilai maksimum. */
export function niceScale(
  values: readonly number[],
  lineCount: number = 3,
): { top: number; ticks: number[] } {
  const max = Math.max(...values, 1);
  const raw = max / lineCount;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10]
      .map((multiple) => multiple * magnitude)
      .find((candidate) => candidate >= raw - 1e-9) ?? raw;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step);
  return { top, ticks };
}

/** Poligon area: garis tren lalu turun ke garis dasar dan kembali ke awal. */
export function areaPolygon(points: readonly Point[], baselineY: number): Point[] {
  if (points.length === 0) return [];
  const first = points[0];
  const last = points[points.length - 1];
  return [
    ...points,
    { x: last.x, y: baselineY },
    { x: first.x, y: baselineY },
  ];
}
