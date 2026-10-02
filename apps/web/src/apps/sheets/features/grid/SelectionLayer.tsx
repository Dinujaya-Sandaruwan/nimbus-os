import type { CSSProperties } from 'react';

import type { PaneGeometry, Rect } from '../../shared/grid/contracts';
import { cellRange, type RangeRef } from '../../shared/model/address';
import { mergeAt } from '../../shared/model/sheet';
import { activeRangeOf, isSingleCell } from '../../shared/store/selection';
import { useSheets } from '../../shared/store/store';

import styles from './Grid.module.css';

/** How far past a pane's edges a rectangle is drawn, so borders at the edge still show. */
const MARGIN = 4;

/** A rectangle cut to the pane, or null when none of it shows. */
function clip(rect: Rect, pane: PaneGeometry): Rect | null {
  const left = Math.max(-MARGIN, rect.left);
  const top = Math.max(-MARGIN, rect.top);
  const right = Math.min(pane.width + MARGIN, rect.left + rect.width);
  const bottom = Math.min(pane.height + MARGIN, rect.top + rect.height);
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}

/** The part of the pane's rows and columns a range covers, so whole columns stay small. */
function shown(range: RangeRef, pane: PaneGeometry): RangeRef | null {
  const top = Math.max(range.top, pane.rows.first - 1, 0);
  const bottom = Math.min(range.bottom, pane.rows.last + 1);
  const left = Math.max(range.left, pane.cols.first - 1, 0);
  const right = Math.min(range.right, pane.cols.last + 1);
  return top > bottom || left > right ? null : { top, bottom, left, right };
}

const box = (rect: Rect): CSSProperties => ({
  left: rect.left,
  top: rect.top,
  width: rect.width,
  height: rect.height,
});

/**
 * The selection, drawn over each pane as Excel 365 does: selected cells
 * shaded grey but for the active cell, a green border round the range
 * with the fill handle at its corner, or with several ranges a thin
 * border round the active cell alone.
 */
export function SelectionLayer({ pane }: { pane: PaneGeometry }) {
  const selection = useSheets((state) => state.selection);
  const editing = useSheets((state) => state.edit !== null);
  const { sheet } = pane;
  const activeArea =
    mergeAt(sheet, selection.active.row, selection.active.col) ??
    cellRange(selection.active.row, selection.active.col);
  const single = isSingleCell(selection, sheet.merges);
  const rectOf = (range: RangeRef) => {
    const part = shown(range, pane);
    return part ? clip(pane.rect(part), pane) : null;
  };
  const active = rectOf(activeArea);

  const shades: Rect[] = [];
  if (!single) {
    for (const range of selection.ranges) {
      const rect = rectOf(range);
      if (!rect) continue;
      // Cut the active cell out of its range's shade: above, below, left and right of it.
      if (active && range === activeRangeOf(selection)) {
        const right = rect.left + rect.width;
        const bottom = rect.top + rect.height;
        const activeRight = active.left + active.width;
        const activeBottom = active.top + active.height;
        const parts: Rect[] = [
          { left: rect.left, top: rect.top, width: rect.width, height: active.top - rect.top },
          { left: rect.left, top: activeBottom, width: rect.width, height: bottom - activeBottom },
          {
            left: rect.left,
            top: active.top,
            width: active.left - rect.left,
            height: active.height,
          },
          { left: activeRight, top: active.top, width: right - activeRight, height: active.height },
        ];
        shades.push(...parts.filter((part) => part.width > 0 && part.height > 0));
      } else shades.push(rect);
    }
  }
  const range = selection.ranges.length === 1 ? rectOf(activeRangeOf(selection)) : null;
  const handle = range && !editing ? range : null;

  return (
    <div className={styles.selection} data-selection="">
      {shades.map((rect, index) => (
        <div key={index} className={styles.shade} style={box(rect)} />
      ))}
      {range && (
        <div
          className={styles.selectionBorder}
          style={box({
            left: range.left - 2,
            top: range.top - 2,
            width: range.width + 3,
            height: range.height + 3,
          })}
        />
      )}
      {!range && active && (
        <div
          className={styles.activeBorder}
          style={box({
            left: active.left - 1,
            top: active.top - 1,
            width: active.width + 1,
            height: active.height + 1,
          })}
        />
      )}
      {handle && (
        <div
          className={styles.fillHandle}
          style={{ left: handle.left + handle.width - 4, top: handle.top + handle.height - 4 }}
        />
      )}
    </div>
  );
}
