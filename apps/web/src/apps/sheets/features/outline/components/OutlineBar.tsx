import type { Axis, OutlineGroup } from '../logic/group';

import styles from './OutlineBar.module.css';

/** Room each level takes across the bar, in pixels. */
export const OUTLINE_STEP = 16;

/** How thick the bar beside the row or column headers is for an outline `depth` levels deep; 0 with none. */
export const outlineBarSize = (depth: number) => (depth ? (depth + 1) * OUTLINE_STEP + 4 : 0);

/**
 * The outline gutter left of the row headers (or above the column
 * headers): the level buttons 1 to depth + 1 in the corner, a bracket
 * along each group and its + or − button at the summary row. `place` says
 * where a row sits along the bar, in the bar's pixels, as the grid lays it
 * out (scrolled); groups off the bar aren't drawn.
 */
export function OutlineBar({
  axis,
  depth,
  groups,
  length,
  headerSize,
  place,
  onLevel,
  onToggle,
}: {
  axis: Axis;
  depth: number;
  groups: readonly OutlineGroup[];
  /** The bar's length along the axis: the grid's visible height (or width). */
  length: number;
  /** The column header's height (or row header's width), where the level buttons go. */
  headerSize: number;
  place: (index: number) => { offset: number; size: number };
  onLevel: (level: number) => void;
  onToggle: (group: OutlineGroup) => void;
}) {
  if (!depth) return null;
  const rows = axis === 'rows';
  const thickness = outlineBarSize(depth);
  const along = (offset: number, size: number, across: number, acrossSize?: number) =>
    rows
      ? { top: offset, height: size, left: across, width: acrossSize }
      : { left: offset, width: size, top: across, height: acrossSize };
  const noun = rows ? 'rows' : 'columns';

  return (
    <div
      className={styles.bar}
      data-axis={axis}
      role="group"
      aria-label={rows ? 'Row outline' : 'Column outline'}
      style={rows ? { width: thickness, height: length } : { height: thickness, width: length }}
    >
      <div className={styles.levels} style={along(Math.max(0, (headerSize - 13) / 2), 13, 2)}>
        {Array.from({ length: depth + 1 }, (_, i) => (
          <button
            key={i}
            type="button"
            className={styles.level}
            aria-label={`Show level ${String(i + 1)} ${noun}`}
            onClick={() => onLevel(i + 1)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {groups.map((item) => {
        const across = (item.level - 1) * OUTLINE_STEP + 6;
        const first = place(item.start);
        const last = place(item.end);
        const summary = item.summary < 0 ? undefined : place(item.summary);
        const lineStart = headerSize + first.offset;
        const lineEnd = headerSize + last.offset + last.size;
        const visible = lineEnd > headerSize && lineStart < length;
        return (
          <span key={`${String(item.level)}-${String(item.start)}`}>
            {!item.collapsed && visible && lineEnd > lineStart && (
              <span
                className={styles.line}
                style={along(lineStart, lineEnd - lineStart, across + 6, 4)}
              />
            )}
            {summary && (
              <button
                type="button"
                className={styles.toggle}
                aria-label={`${item.collapsed ? 'Show' : 'Hide'} detail of ${noun} ${String(item.start + 1)} to ${String(item.end + 1)}`}
                aria-expanded={!item.collapsed}
                style={along(
                  headerSize + summary.offset + Math.max(0, (summary.size - 13) / 2),
                  13,
                  across,
                )}
                onClick={() => onToggle(item)}
              >
                {item.collapsed ? '+' : '−'}
              </button>
            )}
          </span>
        );
      })}
    </div>
  );
}
