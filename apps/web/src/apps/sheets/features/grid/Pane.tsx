import { memo } from 'react';

import type { CellDecorator, GridOverlay } from '../../shared/grid/contracts';
import type { SheetAxes } from '../../shared/layout/axes';
import type { Sheet } from '../../shared/model/sheet';
import type { StyleTable } from '../../shared/model/styles';
import type { DateSystem } from '../../shared/format/dates';
import type { Revisions } from '../../shared/store/revisions';

import { MergeLayer } from './MergeLayer';
import { chunked, paneCols, paneGeometry, paneRows, type Pane } from './panes';
import { Row } from './Row';
import styles from './Grid.module.css';

/** Rows and columns are drawn in chunks this size, so scrolling a little redraws nothing. */
const ROW_CHUNK = 32;
const COL_CHUNK = 8;

interface GridlinesProps {
  axes: SheetAxes;
  rowFrom: number;
  rowTo: number;
  colFrom: number;
  colTo: number;
  baseX: number;
  baseY: number;
}

/** The light lines between cells, one per row and column drawn. */
const Gridlines = memo(function Gridlines({
  axes,
  rowFrom,
  rowTo,
  colFrom,
  colTo,
  baseX,
  baseY,
}: GridlinesProps) {
  const width = axes.cols.offset(colTo + 1) - baseX;
  const height = axes.rows.offset(rowTo + 1) - baseY;
  const lines = [];
  for (let col = colFrom; col <= colTo; col++)
    if (axes.cols.size(col) > 0)
      lines.push(
        <div
          key={`c${col}`}
          className={styles.vline}
          style={{ left: axes.cols.end(col) - 1 - baseX, height }}
        />,
      );
  for (let row = rowFrom; row <= rowTo; row++)
    if (axes.rows.size(row) > 0)
      lines.push(
        <div
          key={`r${row}`}
          className={styles.hline}
          style={{ top: axes.rows.end(row) - 1 - baseY, width }}
        />,
      );
  return lines;
});

export interface PaneViewProps {
  pane: Pane;
  sheet: Sheet;
  styles: StyleTable;
  axes: SheetAxes;
  scale: number;
  dateSystem: DateSystem;
  decorators: readonly CellDecorator[];
  overlays: readonly GridOverlay[];
  revisions: Revisions;
  /** The store's revision, which bumps on every change. */
  revision: number;
  fonts: number;
}

/**
 * One pane of cells: gridlines, rows and merged cells drawn for whole
 * chunks around what shows and slid into place, with the overlays over
 * them in the pane's own pixels.
 */
export function PaneView(props: PaneViewProps) {
  const { pane, sheet, axes, scale, decorators, revisions, revision } = props;
  const rows = chunked(paneRows(pane, axes), ROW_CHUNK, pane.rowMin, pane.rowMax);
  const cols = chunked(paneCols(pane, axes), COL_CHUNK, pane.colMin, pane.colMax);
  const baseX = axes.cols.offset(cols.from);
  const baseY = axes.rows.offset(rows.from);
  const geometry = paneGeometry(pane, sheet, axes, scale);

  const drawn = [];
  for (let row = rows.from; row <= rows.to; row++) {
    if (axes.rows.size(row) <= 0) continue;
    const volatile = decorators.some((each) => each.volatile?.(sheet, row));
    drawn.push(
      <Row
        key={row}
        sheet={sheet}
        styles={props.styles}
        axes={axes}
        row={row}
        top={axes.rows.offset(row) - baseY}
        scale={scale}
        colFrom={cols.from}
        colTo={cols.to}
        baseX={baseX}
        dateSystem={props.dateSystem}
        decorators={decorators}
        revision={volatile ? revision : revisions.row(sheet.id, row)}
        fonts={props.fonts}
      />,
    );
  }

  return (
    <div
      className={styles.pane}
      style={{ left: pane.left, top: pane.top, width: pane.width, height: pane.height }}
      data-pane={pane.key}
    >
      <div
        className={styles.content}
        style={{ transform: `translate(${baseX - pane.originX}px, ${baseY - pane.originY}px)` }}
      >
        {sheet.showGridlines && (
          <Gridlines
            axes={axes}
            rowFrom={rows.from}
            rowTo={rows.to}
            colFrom={cols.from}
            colTo={cols.to}
            baseX={baseX}
            baseY={baseY}
          />
        )}
        {drawn}
        {sheet.merges.length > 0 && (
          <MergeLayer
            sheet={sheet}
            styles={props.styles}
            axes={axes}
            scale={scale}
            area={{ top: rows.from, bottom: rows.to, left: cols.from, right: cols.to }}
            baseX={baseX}
            baseY={baseY}
            dateSystem={props.dateSystem}
            decorators={decorators}
            revision={revisions.sheet(sheet.id)}
            fonts={props.fonts}
          />
        )}
      </div>
      {props.overlays.map((Overlay, index) => (
        <Overlay key={index} pane={geometry} />
      ))}
    </div>
  );
}
