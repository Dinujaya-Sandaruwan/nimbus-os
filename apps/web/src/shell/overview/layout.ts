import type { Bounds } from '../window/geometry';

export interface OverviewItem {
  id: string;
  bounds: Bounds;
}

const GAP = 28;
/** Extra vertical space under each window for its title label. */
const LABEL_SPACE = 30;

/**
 * Arranges windows in a grid inside `area`, keeping each window's aspect
 * ratio, never enlarging a window, and preserving their rough reading
 * order (top-to-bottom, left-to-right) so windows move as little as
 * possible.
 */
export function overviewLayout(items: OverviewItem[], area: Bounds): Map<string, Bounds> {
  const result = new Map<string, Bounds>();
  if (items.length === 0 || area.width <= 0 || area.height <= 0) return result;

  const sorted = [...items].sort(
    (a, b) =>
      a.bounds.y + a.bounds.height / 2 - (b.bounds.y + b.bounds.height / 2) ||
      a.bounds.x - b.bounds.x,
  );
  const count = sorted.length;
  const averageAspect =
    sorted.reduce((sum, item) => sum + item.bounds.width / item.bounds.height, 0) / count;

  // Pick the column count that gives windows the largest scale.
  let best = { columns: 1, scale: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const cellWidth = (area.width - GAP * (columns + 1)) / columns;
    const cellHeight = (area.height - (GAP + LABEL_SPACE) * rows - GAP) / rows;
    const scale = Math.min(cellWidth / averageAspect, cellHeight);
    if (scale > best.scale) best = { columns, scale };
  }

  const columns = best.columns;
  const rows = Math.ceil(count / columns);
  const cellWidth = (area.width - GAP * (columns + 1)) / columns;
  const cellHeight = (area.height - (GAP + LABEL_SPACE) * rows - GAP) / rows;

  sorted.forEach((item, index) => {
    const row = Math.floor(index / columns);
    const inRow = row === rows - 1 ? count - row * columns : columns;
    const column = index % columns;
    // Centre partially filled last rows.
    const rowOffset = ((columns - inRow) * (cellWidth + GAP)) / 2;
    const scale = Math.min(1, cellWidth / item.bounds.width, cellHeight / item.bounds.height);
    const width = item.bounds.width * scale;
    const height = item.bounds.height * scale;
    const cellX = area.x + GAP + column * (cellWidth + GAP) + rowOffset;
    const cellY = area.y + GAP + row * (cellHeight + GAP + LABEL_SPACE);
    result.set(item.id, {
      x: Math.round(cellX + (cellWidth - width) / 2),
      y: Math.round(cellY + (cellHeight - height) / 2),
      width: Math.round(width),
      height: Math.round(height),
    });
  });
  return result;
}
