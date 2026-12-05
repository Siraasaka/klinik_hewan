import { describe, expect, it } from "vitest";
import { arcPolygon, areaPolygon, donutArcs, niceScale } from "./report-charts";

describe("donutArcs", () => {
  it("membagi satu putaran sesuai proporsi", () => {
    const arcs = donutArcs([50, 30, 20]);

    expect(arcs).toHaveLength(3);
    expect(arcs[0].start).toBe(0);
    expect(arcs[2].end).toBeCloseTo(Math.PI * 2, 10);
    expect(arcs[0].end - arcs[0].start).toBeCloseTo(Math.PI, 10);
  });

  it("mengabaikan nilai nol dan negatif", () => {
    expect(donutArcs([0, 0])).toEqual([]);
    expect(donutArcs([-1, 10])[1].end).toBeCloseTo(Math.PI * 2, 10);
  });
});

describe("arcPolygon", () => {
  it("mulai dari pusat dan berakhir pada sudut yang diminta", () => {
    const points = arcPolygon(100, 100, 10, { start: 0, end: Math.PI / 2 }, 2);

    expect(points[0]).toEqual({ x: 100, y: 100 });
    expect(points[1].x).toBeCloseTo(100, 10);
    expect(points[1].y).toBeCloseTo(110, 10);
    expect(points.at(-1)?.x).toBeCloseTo(110, 10);
    expect(points.at(-1)?.y).toBeCloseTo(100, 10);
  });
});

describe("niceScale", () => {
  it("membulatkan puncak ke atas dan menghasilkan tick menaik", () => {
    const { top, ticks } = niceScale([0, 900_000, 1_250_000]);

    expect(top).toBeGreaterThanOrEqual(1_250_000);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1)).toBe(top);
    expect(ticks).toHaveLength(4);
  });

  it("tetap punya puncak saat semua nilai nol", () => {
    const { top, ticks } = niceScale([0, 0, 0]);

    expect(top).toBeGreaterThan(0);
    expect(ticks.at(-1)).toBe(top);
    expect(ticks.length).toBeGreaterThan(1);
  });
});

describe("areaPolygon", () => {
  it("menutup poligon ke garis dasar", () => {
    const points = [
      { x: 0, y: 10 },
      { x: 20, y: 30 },
    ];

    expect(areaPolygon(points, 0)).toEqual([
      { x: 0, y: 10 },
      { x: 20, y: 30 },
      { x: 20, y: 0 },
      { x: 0, y: 0 },
    ]);
    expect(areaPolygon([], 0)).toEqual([]);
  });
});
