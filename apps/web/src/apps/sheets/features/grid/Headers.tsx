import type { SheetAxes } from '../../shared/layout/axes';
import { columnName } from '../../shared/model/address';

import type { Pane } from './panes';
import { visibleSpan } from './panes';
import styles from './Grid.module.css';

/** How a header shows: plain, beside the selection, or wholly selected. */
export type HeaderState = 'none' | 'near' | 'full';

export interface HeaderProps {
  axes: SheetAxes;
  /** The panes along the strip: the top row of panes for columns, the left column for rows. */
  panes: readonly Pane[];
  /** Header text size in pixels. */
  fontSize: number;
  /** How each header shows, for the selection; plain when absent. */
  state?: (index: number) => HeaderState;
}

const stateClass = (state: HeaderState) =>
  state === 'full' ? styles.headFull : state === 'near' ? styles.headNear : '';

/** The state as a data attribute, absent when plain. */
const shownState = (state: HeaderState | undefined) =>
  state && state !== 'none' ? state : undefined;

/** The column letters above the cells. */
export function ColumnHeaders({ axes, panes, fontSize, state }: HeaderProps) {
  return panes.map((pane) => {
    const { first, last } = visibleSpan(
      axes.cols,
      pane.originX,
      pane.width,
      pane.colMin,
      pane.colMax,
    );
    const heads = [];
    for (let col = first; col <= last; col++) {
      const width = axes.cols.size(col);
      if (width <= 0) continue;
      heads.push(
        <div
          key={col}
          className={`${styles.colHead} ${stateClass(state?.(col) ?? 'none')}`}
          data-hidden-before={col > 0 && axes.cols.size(col - 1) === 0 ? '' : undefined}
          data-state={shownState(state?.(col))}
          style={{ left: axes.cols.offset(col) - pane.originX, width }}
          data-col={col}
        >
          {columnName(col)}
        </div>,
      );
    }
    return (
      <div
        key={pane.key}
        className={styles.headPane}
        style={{ left: pane.left, width: pane.width, fontSize }}
      >
        {heads}
      </div>
    );
  });
}

/** The row numbers left of the cells. */
export function RowHeaders({ axes, panes, fontSize, state }: HeaderProps) {
  return panes.map((pane) => {
    const { first, last } = visibleSpan(
      axes.rows,
      pane.originY,
      pane.height,
      pane.rowMin,
      pane.rowMax,
    );
    const heads = [];
    for (let row = first; row <= last; row++) {
      const height = axes.rows.size(row);
      if (height <= 0) continue;
      heads.push(
        <div
          key={row}
          className={`${styles.rowHead} ${stateClass(state?.(row) ?? 'none')}`}
          data-hidden-before={row > 0 && axes.rows.size(row - 1) === 0 ? '' : undefined}
          data-state={shownState(state?.(row))}
          style={{ top: axes.rows.offset(row) - pane.originY, height }}
          data-row={row}
        >
          {row + 1}
        </div>,
      );
    }
    return (
      <div
        key={pane.key}
        className={styles.headPane}
        style={{ top: pane.top, height: pane.height, fontSize }}
      >
        {heads}
      </div>
    );
  });
}
