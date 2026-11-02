const MARGIN = 6;

/**
 * Where a submenu goes beside its row: to the right unless that runs off
 * the screen, then to the left, and moved up rather than off the bottom.
 */
export function placeSubmenu(
  row: { left: number; right: number; top: number },
  size: { width: number; height: number },
  screen: { width: number; height: number },
): { x: number; y: number } {
  const x = row.right + size.width > screen.width - MARGIN ? row.left - size.width : row.right;
  const y = Math.min(row.top - 4, screen.height - size.height - MARGIN);
  return { x: Math.max(MARGIN, x), y: Math.max(MARGIN, y) };
}
