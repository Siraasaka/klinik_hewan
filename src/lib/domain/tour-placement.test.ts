import { describe, expect, it } from "vitest";
import { placeTourCard, type TourRect } from "./tour-placement";

const card = { width: 352, height: 220 };

function overlap(a: TourRect, b: TourRect) {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

function placed(
  target: TourRect,
  viewport = { width: 1440, height: 900 },
) {
  return placeTourCard({ target, card, viewport });
}

function cardRect(p: ReturnType<typeof placed>): TourRect {
  return { top: p.top, left: p.left, width: p.width, height: p.maxHeight };
}

describe("placeTourCard", () => {
  it("sidebar kiri → kartu di kanan, tidak menimpa", () => {
    const target = { top: 120, left: 0, width: 272, height: 40 };
    const p = placed(target);
    expect(p.placement).toBe("right");
    expect(overlap(cardRect(p), target)).toBe(false);
    expect(p.left).toBeGreaterThanOrEqual(272);
  });

  it("bottom nav → kartu di atas item", () => {
    const target = { top: 740, left: 180, width: 40, height: 56 };
    const p = placed(target, { width: 390, height: 800 });
    expect(p.placement).toBe("top");
    expect(overlap(cardRect(p), target)).toBe(false);
    expect(p.top + p.maxHeight).toBeLessThanOrEqual(target.top);
  });

  it("top nav → kartu di bawah nav", () => {
    const target = { top: 0, left: 900, width: 90, height: 64 };
    const p = placed(target);
    expect(p.placement).toBe("bottom");
    expect(p.top).toBeGreaterThanOrEqual(target.height);
  });

  it("target tengah → salah satu sisi yang muat dan tidak overlap", () => {
    const target = { top: 300, left: 520, width: 400, height: 180 };
    const p = placed(target);
    expect(overlap(cardRect(p), target)).toBe(false);
    expect(p.left).toBeGreaterThanOrEqual(12);
    expect(p.top).toBeGreaterThanOrEqual(12);
    expect(p.left + p.width).toBeLessThanOrEqual(1428);
    expect(p.top + p.maxHeight).toBeLessThanOrEqual(888);
  });

  it("layar sempit: kartu tidak melebar keluar viewport", () => {
    const target = { top: 300, left: 100, width: 190, height: 80 };
    const p = placed(target, { width: 320, height: 640 });
    expect(p.width).toBeLessThanOrEqual(296);
    expect(p.left).toBeGreaterThanOrEqual(12);
    expect(p.left + p.width).toBeLessThanOrEqual(308);
  });

  it("HP: target di kolom kiri → kartu menempel di tepi bawah", () => {
    const target = { top: 120, left: 12, width: 264, height: 40 };
    const p = placed(target, { width: 390, height: 800 });
    expect(p.placement).toBe("bottom");
    expect(p.top + p.maxHeight).toBe(788);
    expect(overlap(cardRect(p), target)).toBe(false);
  });

  it("HP: target di bawah 55% → kartu menempel di tepi atas", () => {
    const target = { top: 620, left: 40, width: 300, height: 60 };
    const p = placed(target, { width: 390, height: 800 });
    expect(p.placement).toBe("top");
    expect(p.top).toBe(12);
    expect(overlap(cardRect(p), target)).toBe(false);
  });

  it("tanpa target: kartu di tengah", () => {
    const p = placeTourCard({
      target: null,
      card,
      viewport: { width: 390, height: 800 },
    });
    expect(p.placement).toBe("center");
    expect(p.left).toBeGreaterThan(0);
    expect(p.top).toBeGreaterThan(0);
  });
});
