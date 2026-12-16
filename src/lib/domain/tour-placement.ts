export type TourRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

export type TourSize = { width: number; height: number };

export type TourPlacement = "top" | "bottom" | "left" | "right" | "center";

export type TourCardPosition = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: TourPlacement;
};

const SIDES: readonly TourPlacement[] = ["top", "bottom", "left", "right"];

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function intersects(a: TourRect, b: TourRect) {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

/** Urutan kandidat mengikuti posisi target: sidebar → kanan, bottom nav → atas. */
function candidateOrder(target: TourRect, viewport: TourSize): TourPlacement[] {
  const inLeftColumn = target.left + target.width / 2 < viewport.width * 0.3;
  if (inLeftColumn) return ["right", "bottom", "top", "left"];
  const inBottomBand = target.top > viewport.height * 0.72;
  if (inBottomBand) return ["top", "bottom", "left", "right"];
  const inTopBand = target.top < viewport.height * 0.18;
  if (inTopBand) return ["bottom", "top", "right", "left"];
  return ["bottom", "top", "right", "left"];
}

function candidateRect(
  side: TourPlacement,
  target: TourRect,
  cardWidth: number,
  cardHeight: number,
  viewport: TourSize,
  margin: number,
  gap: number,
): TourRect {
  const centeredLeft = target.left + target.width / 2 - cardWidth / 2;
  const centeredTop = target.top + target.height / 2 - cardHeight / 2;

  switch (side) {
    case "top":
      return {
        top: target.top - gap - cardHeight,
        left: clamp(centeredLeft, margin, viewport.width - cardWidth - margin),
        width: cardWidth,
        height: cardHeight,
      };
    case "bottom":
      return {
        top: target.top + target.height + gap,
        left: clamp(centeredLeft, margin, viewport.width - cardWidth - margin),
        width: cardWidth,
        height: cardHeight,
      };
    case "left":
      return {
        top: clamp(centeredTop, margin, viewport.height - cardHeight - margin),
        left: target.left - gap - cardWidth,
        width: cardWidth,
        height: cardHeight,
      };
    case "right":
      return {
        top: clamp(centeredTop, margin, viewport.height - cardHeight - margin),
        left: target.left + target.width + gap,
        width: cardWidth,
        height: cardHeight,
      };
    default:
      return {
        top: margin,
        left: margin,
        width: cardWidth,
        height: cardHeight,
      };
  }
}

function fits(rect: TourRect, target: TourRect, viewport: TourSize, margin: number) {
  return (
    rect.left >= margin &&
    rect.top >= margin &&
    rect.left + rect.width <= viewport.width - margin &&
    rect.top + rect.height <= viewport.height - margin &&
    !intersects(rect, target)
  );
}

/**
 * Pilih posisi kartu yang tidak menimpa target. Murni supaya bisa diuji tanpa DOM.
 * Bila tidak ada sisi yang muat, kartu diletakkan di sisi dengan ruang terbesar
 * dan dipendekkan (scroll internal) — target tetap tidak tertutup bila memungkinkan.
 */
export function placeTourCard({
  target,
  card,
  viewport,
  margin = 12,
  gap = 12,
}: {
  target: TourRect | null;
  card: TourSize;
  viewport: TourSize;
  margin?: number;
  gap?: number;
}): TourCardPosition {
  const width = Math.min(card.width, viewport.width - margin * 2);
  const height = Math.min(card.height, viewport.height - margin * 2);

  if (!target) {
    return {
      top: (viewport.height - height) / 2,
      left: (viewport.width - width) / 2,
      width,
      maxHeight: height,
      placement: "center",
    };
  }

  // Di HP kartu menempel ke tepi layar supaya menu di belakang target tetap
  // terbaca: target di kolom kiri → tepi bawah, target di bawah 55% → tepi atas.
  if (viewport.width < 640) {
    const centerX = target.left + target.width / 2;
    const inLeftColumn = target.left + target.width < viewport.width * 0.85;
    const pinAtBottom = inLeftColumn;
    const pinAtTop = !inLeftColumn && target.top > viewport.height * 0.55;

    if (pinAtBottom || pinAtTop) {
      const left = clamp(centerX - width / 2, margin, viewport.width - width - margin);
      const rect: TourRect = {
        top: pinAtBottom ? viewport.height - height - margin : margin,
        left,
        width,
        height,
      };
      if (!intersects(rect, target)) {
        return {
          ...rect,
          maxHeight: height,
          placement: pinAtBottom ? "bottom" : "top",
        };
      }
    }
  }

  for (const side of candidateOrder(target, viewport)) {
    const rect = candidateRect(side, target, width, height, viewport, margin, gap);
    if (fits(rect, target, viewport, margin)) {
      return {
        top: rect.top,
        left: rect.left,
        width,
        maxHeight: height,
        placement: side,
      };
    }
  }

  const spaceAbove = target.top - gap - margin;
  const spaceBelow = viewport.height - (target.top + target.height) - gap - margin;
  const placement: TourPlacement = spaceAbove >= spaceBelow ? "top" : "bottom";
  const available = Math.max(96, Math.min(height, placement === "top" ? spaceAbove : spaceBelow));
  const top =
    placement === "top"
      ? target.top - gap - available
      : target.top + target.height + gap;

  return {
    top: clamp(top, margin, viewport.height - available - margin),
    left: clamp(
      target.left + target.width / 2 - width / 2,
      margin,
      viewport.width - width - margin,
    ),
    width,
    maxHeight: available,
    placement,
  };
}

/** Dipakai tes: pastikan kandidat standar tetap tersedia. */
export const TOUR_PLACEMENT_SIDES = SIDES;
