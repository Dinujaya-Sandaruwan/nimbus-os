export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PreviewPlace {
  left: number;
  width: number;
  /** One of these two, so a short note stays next to its link when opening upwards. */
  top?: number;
  bottom?: number;
  maxHeight: number;
}

const MARGIN = 8;
const GAP = 6;
export const PREVIEW_WIDTH = 460;
export const PREVIEW_HEIGHT = 360;
/** Under this it's more pleasant to go to the other side. */
const ENOUGH = 180;

/** Where a popover goes for an anchor, with everything measured within its host. */
export function placePreview(
  anchor: Box,
  host: { width: number; height: number },
  side: 'below' | 'beside',
): PreviewPlace {
  const width = Math.min(PREVIEW_WIDTH, host.width - MARGIN * 2);
  const clampLeft = (left: number) => Math.max(MARGIN, Math.min(left, host.width - width - MARGIN));

  if (side === 'beside') {
    const onRight = anchor.right + GAP + width + MARGIN <= host.width;
    const onLeft = anchor.left - GAP - width >= MARGIN;
    const left = onRight || !onLeft ? anchor.right + GAP : anchor.left - GAP - width;
    const maxHeight = Math.min(PREVIEW_HEIGHT, host.height - MARGIN * 2);
    return {
      left: clampLeft(left),
      width,
      // In line with the row, pushed up only as far as it takes to fit.
      top: Math.max(MARGIN, Math.min(anchor.top, host.height - maxHeight - MARGIN)),
      maxHeight,
    };
  }

  const below = host.height - anchor.bottom - GAP - MARGIN;
  const above = anchor.top - GAP - MARGIN;
  const left = clampLeft(anchor.left);
  if (below >= ENOUGH || below >= above) {
    return {
      left,
      width,
      top: anchor.bottom + GAP,
      maxHeight: Math.min(PREVIEW_HEIGHT, Math.max(below, 0)),
    };
  }
  return {
    left,
    width,
    bottom: host.height - anchor.top + GAP,
    maxHeight: Math.min(PREVIEW_HEIGHT, above),
  };
}
