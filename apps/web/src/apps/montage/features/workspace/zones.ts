/** Working out where a dragged panel would dock. */
import type { DockZone } from './layout';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Height of a frame's tab strip; dropping there always adds a tab. */
export const TAB_STRIP = 26;

/**
 * The zone of a frame under the pointer: its tab strip or middle adds a
 * tab, and the outer quarter on each side docks beside it.
 */
export function zoneAt(box: Box, x: number, y: number): DockZone {
  const rx = (x - box.left) / box.width;
  const ry = (y - box.top) / box.height;
  if (y - box.top < TAB_STRIP) return 'center';
  const edges: [DockZone, number][] = [
    ['left', rx],
    ['right', 1 - rx],
    ['top', ry],
    ['bottom', 1 - ry],
  ];
  const [zone, distance] = edges.reduce((a, b) => (b[1] < a[1] ? b : a));
  return distance < 0.25 ? zone : 'center';
}

/** The part of a frame a zone covers, for the drop highlight. */
export function zoneBox(box: Box, zone: DockZone): Box {
  const { left, top, width, height } = box;
  switch (zone) {
    case 'left':
      return { left, top, width: width / 2, height };
    case 'right':
      return { left: left + width / 2, top, width: width / 2, height };
    case 'top':
      return { left, top, width, height: height / 2 };
    case 'bottom':
      return { left, top: top + height / 2, width, height: height / 2 };
    case 'center':
      return box;
  }
}
