import { useEffect, useMemo, useRef } from 'react';

import type { PaneGeometry } from '../../shared/grid/contracts';
import { columnLeft, rowTop, type AnchorPoint, type PixelRect } from '../../shared/model/anchor';
import type { Chart } from '../../shared/model/charts';
import type { Workbook } from '../../shared/model/workbook';
import { useSheets, useSheetsStore } from '../../shared/store/store';
import { ChartFrame } from './ChartFrame';
import styles from './ChartLayer.module.css';
import {
  deleteChart,
  deselectChart,
  FORMAT_CHART_PANE,
  moveChart,
  selectChart,
  updateChart,
} from './commands';
import { resolveChart } from './resolve';

/** Where an anchor corner falls in a pane: its cell's corner plus the offset, at the zoom. */
function panePoint(pane: PaneGeometry, point: AnchorPoint): { x: number; y: number } {
  const cell = pane.rect({ top: point.row, left: point.col, bottom: point.row, right: point.col });
  return {
    x: cell.left + Math.min(point.colOffset * pane.scale, cell.width),
    y: cell.top + Math.min(point.rowOffset * pane.scale, cell.height),
  };
}

/** A chart's box in the pane's pixels. */
function paneRect(pane: PaneGeometry, chart: Chart): PixelRect {
  const from = panePoint(pane, chart.anchor.from);
  const to = panePoint(pane, chart.anchor.to);
  return {
    x: from.x,
    y: from.y,
    width: Math.max(0, to.x - from.x),
    height: Math.max(0, to.y - from.y),
  };
}

/** A box in the pane's pixels as sheet pixels, which is what anchors are made from. */
function sheetRect(pane: PaneGeometry, rect: PixelRect): PixelRect {
  const { sheet, scale } = pane;
  const col = pane.cols.first;
  const row = pane.rows.first;
  return {
    x: columnLeft(sheet, col) + (rect.x - pane.x(col)) / scale,
    y: rowTop(sheet, row) + (rect.y - pane.y(row)) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

/** One chart over the cells, its data read from the workbook as it stands. */
function SheetChart({
  pane,
  workbook,
  chart,
  revision,
}: {
  pane: PaneGeometry;
  workbook: Workbook;
  chart: Chart;
  revision: number;
}) {
  const store = useSheetsStore();
  const drawing = useSheets((state) => state.drawing);
  // The revision stands in for the cells the chart reads, which change in place.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => resolveChart(workbook, chart), [workbook, chart, revision]);
  const active = drawing?.sheetId === pane.sheet.id && drawing.id === chart.id;
  const holder = useRef<HTMLDivElement>(null);
  // A chart picked from the ribbon or a dialog takes the keyboard, so Delete and the arrows reach it.
  useEffect(() => {
    if (!active) return;
    const frame = holder.current?.querySelector<HTMLElement>('[role="figure"]');
    if (frame && !frame.contains(document.activeElement)) frame.focus({ preventScroll: true });
  }, [active]);
  const rect = paneRect(pane, chart);
  if (rect.x > pane.width || rect.y > pane.height || rect.x + rect.width < 0) return null;
  if (rect.y + rect.height < 0 || rect.width <= 0 || rect.height <= 0) return null;
  return (
    <div ref={holder} className={styles.chart}>
      <ChartFrame
        chart={chart}
        data={data}
        rect={rect}
        theme={workbook.theme}
        active={active}
        part={active ? drawing.part : null}
        onActivate={() => selectChart(store, chart.id)}
        onPartChange={(part) => selectChart(store, chart.id, part)}
        onRectChange={(next) => moveChart(store, chart.id, sheetRect(pane, next))}
        onChange={(next) => updateChart(store, next)}
        onDelete={() => deleteChart(store, chart.id)}
        onFormat={(part) => {
          selectChart(store, chart.id, part);
          store.getState().showPane(FORMAT_CHART_PANE);
        }}
      />
    </div>
  );
}

/**
 * The sheet's charts, floating over the cells of a pane: a click picks
 * one, a drag moves or sizes it, Delete removes it and Escape lets go.
 * A GridOverlay: the app hands it to the grid.
 */
export function ChartLayer({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  const revision = useSheets((state) => state.revision);
  const workbook = store.getState().engine.workbook;
  const charts = pane.sheet.charts ?? [];
  if (charts.length === 0) return null;
  return (
    <div
      className={styles.layer}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        // Keys typed at a chart are its own; the shortcuts that reach the window still work.
        if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
        if (event.key === 'Escape') deselectChart(store);
      }}
    >
      {charts.map((chart) => (
        <SheetChart
          key={chart.id}
          pane={pane}
          workbook={workbook}
          chart={chart}
          revision={revision}
        />
      ))}
    </div>
  );
}
