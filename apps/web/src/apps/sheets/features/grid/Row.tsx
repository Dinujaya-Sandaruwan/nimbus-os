import { memo } from 'react';

import type { CellDecorator } from '../../shared/grid/contracts';
import type { SheetAxes } from '../../shared/layout/axes';
import type { Sheet } from '../../shared/model/sheet';
import type { StyleTable } from '../../shared/model/styles';
import type { DateSystem } from '../../shared/format/dates';

import { Items } from './Items';
import { layoutRow } from './rowLayout';
import styles from './Grid.module.css';

export interface RowProps {
  sheet: Sheet;
  styles: StyleTable;
  axes: SheetAxes;
  row: number;
  /** The row's top, from the top of the chunk drawn. */
  top: number;
  scale: number;
  colFrom: number;
  colTo: number;
  baseX: number;
  dateSystem: DateSystem;
  decorators: readonly CellDecorator[];
  /** Changes when the row needs drawing again; see Revisions. */
  revision: number;
  /** The measured widths changed, as when a font loads. */
  fonts: number;
}

/**
 * One row of cells. Rows are drawn again only when their props change:
 * their revision, the columns drawn, or the layout, so typing into a cell
 * redraws one row however many show.
 */
export const Row = memo(function Row(props: RowProps) {
  const height = props.axes.rows.size(props.row);
  const items = layoutRow(props);
  return (
    <div className={styles.row} style={{ top: props.top, height }} data-row={props.row}>
      <Items items={items} height={height} />
    </div>
  );
});
