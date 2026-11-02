import { useEffect, useMemo, useRef } from 'react';

import type { PaneGeometry } from '../../shared/grid/contracts';
import { inPane, paneRect, sheetRect } from '../../shared/grid/floating';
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
  const rect = paneRect(pane, chart.anchor);
  if (!inPane(pane, rect)) return null;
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
