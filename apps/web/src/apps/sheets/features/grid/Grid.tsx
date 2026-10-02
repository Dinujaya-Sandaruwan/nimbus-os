import {
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';

import type { CellDecorator, GridOverlay } from '../../shared/grid/contracts';
import { sheetAxes } from '../../shared/layout/axes';
import { MAX_COLS, MAX_ROWS } from '../../shared/model/address';
import { clearMeasurements } from '../../shared/render/measure';
import { fontPx } from '../../shared/render/cellCss';
import {
  activeSheetOf,
  useSheets,
  useSheetsStore,
  type SheetsStore,
} from '../../shared/store/store';

import { columnHeaderHeight, rowHeaderWidth } from './headerSize';
import { ColumnHeaders, RowHeaders, type HeaderState } from './Headers';
import { PaneView } from './Pane';
import { panesOf, paneRows, type Pane } from './panes';
import { clampScroll } from './scrolling';
import { VerticalScrollbar } from './Scrollbar';
import styles from './Grid.module.css';

const NONE: readonly never[] = [];

export interface GridProps {
  /** Change how cells look, as conditional formatting does. Keep the array stable. */
  decorators?: readonly CellDecorator[];
  /** Drawn over the cells in every pane. Keep the array stable. */
  overlays?: readonly GridOverlay[];
  /** How each column and row header shows, for the selection. */
  colHeaderState?: (col: number) => HeaderState;
  rowHeaderState?: (row: number) => HeaderState;
  /** Handlers on the cell area, which the keyboard and pointer features attach. */
  cellProps?: HTMLAttributes<HTMLDivElement>;
  /** Handlers on the header strips, for selecting and resizing whole rows and columns. */
  colHeaderProps?: HTMLAttributes<HTMLDivElement>;
  rowHeaderProps?: HTMLAttributes<HTMLDivElement>;
  cornerProps?: HTMLAttributes<HTMLDivElement>;
  /** Drawn over the whole grid, as the cell editor is. */
  children?: ReactNode;
  /** The cell area, for features that measure against it. */
  cellsRef?: RefObject<HTMLDivElement | null>;
}

/** Scrolls with the wheel, or zooms with Ctrl, as Excel does. */
function wheel(store: SheetsStore, event: WheelEvent) {
  event.preventDefault();
  const state = store.getState();
  const sheet = activeSheetOf(state);
  if (event.ctrlKey || event.metaKey) {
    if (event.deltaY) state.setZoom(sheet.zoom + (event.deltaY < 0 ? 10 : -10));
    return;
  }
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  let dx = event.deltaX;
  let dy = event.deltaY;
  if (event.deltaMode === 1) {
    dx *= axes.cols.base;
    dy *= axes.rows.base;
  } else if (event.deltaMode === 2) {
    dx *= state.viewport.width;
    dy *= state.viewport.height;
  }
  if (event.shiftKey && !dx) [dx, dy] = [dy, 0];
  const next = clampScroll(sheet, axes, state.viewport, state.scroll.x + dx, state.scroll.y + dy);
  state.scrollTo(next.x, next.y);
}

/** Bumps when a font finishes loading, after which widths are measured again. */
function useFontsLoaded(): number {
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    const fonts = typeof document === 'undefined' ? undefined : document.fonts;
    if (!fonts?.addEventListener) return;
    const done = () => {
      clearMeasurements();
      setLoaded((n) => n + 1);
    };
    fonts.addEventListener('loadingdone', done);
    return () => fonts.removeEventListener('loadingdone', done);
  }, []);
  return loaded;
}

/**
 * The worksheet: column letters, row numbers and the cells, drawn as DOM
 * for only the rows and columns showing, in Excel's look whatever the
 * desktop's theme. The vertical scroll bar is at its right; the
 * horizontal one is placed beside the sheet tabs (HorizontalScrollbar).
 */
export function Grid({
  decorators = NONE,
  overlays = NONE,
  colHeaderState,
  rowHeaderState,
  cellProps,
  colHeaderProps,
  rowHeaderProps,
  cornerProps,
  children,
  cellsRef,
}: GridProps) {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  const workbook = useSheets((state) => state.engine.workbook);
  const revision = useSheets((state) => state.revision);
  const revisions = useSheets((state) => state.revisions);
  const scroll = useSheets((state) => state.scroll);
  const viewport = useSheets((state) => state.viewport);
  const layout = useSheets((state) => state.revisions.layout(state.activeSheet));
  const fonts = useFontsLoaded();
  const own = useRef<HTMLDivElement>(null);
  const cells = cellsRef ?? own;

  const axes = sheetAxes(sheet, layout);
  const scale = sheet.zoom / 100;
  const panes = panesOf(sheet, axes, scroll, viewport.width, viewport.height);
  const lastRow = panes.reduce((last, pane) => Math.max(last, paneRows(pane, axes).last), 0);
  const headWidth = rowHeaderWidth(lastRow, scale);
  const headHeight = columnHeaderHeight(scale);
  const headFont = fontPx(11, Math.max(scale, 0.4));

  useEffect(() => {
    const element = cells.current;
    if (!element) return;
    const report = () => {
      // A window not laid out yet (or a test) keeps the size it was given.
      if (!element.clientWidth && !element.clientHeight) return;
      const { width, height } = store.getState().viewport;
      if (width !== element.clientWidth || height !== element.clientHeight)
        store.getState().set({
          viewport: { width: element.clientWidth, height: element.clientHeight },
        });
    };
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => observer.disconnect();
  }, [store, cells]);

  useEffect(() => {
    const element = cells.current;
    if (!element) return;
    const listener = (event: WheelEvent) => wheel(store, event);
    element.addEventListener('wheel', listener, { passive: false });
    store.getState().set({ focus: () => element.focus({ preventScroll: true }) });
    return () => element.removeEventListener('wheel', listener);
  }, [store, cells]);

  const top = (pane: Pane) => pane.top === 0;
  const left = (pane: Pane) => pane.left === 0;
  return (
    <div
      className={styles.grid}
      style={{
        gridTemplateColumns: `${headWidth}px minmax(0, 1fr) auto`,
        gridTemplateRows: `${headHeight}px minmax(0, 1fr)`,
      }}
    >
      <div className={styles.corner} {...cornerProps} />
      <div className={styles.colHeads} {...colHeaderProps}>
        <ColumnHeaders
          axes={axes}
          panes={panes.filter(top)}
          fontSize={headFont}
          state={colHeaderState}
        />
      </div>
      <div className={styles.vscroll}>
        <VerticalScrollbar />
      </div>
      <div className={styles.rowHeads} {...rowHeaderProps}>
        <RowHeaders
          axes={axes}
          panes={panes.filter(left)}
          fontSize={headFont}
          state={rowHeaderState}
        />
      </div>
      <div
        ref={cells}
        className={styles.cells}
        role="grid"
        aria-label={sheet.name}
        aria-rowcount={MAX_ROWS}
        aria-colcount={MAX_COLS}
        tabIndex={0}
        {...cellProps}
      >
        {panes.map((pane) => (
          <PaneView
            key={pane.key}
            pane={pane}
            sheet={sheet}
            styles={workbook.styles}
            axes={axes}
            scale={scale}
            dateSystem={workbook.date1904 ? 1904 : 1900}
            decorators={decorators}
            overlays={overlays}
            revisions={revisions}
            revision={revision}
            fonts={fonts}
          />
        ))}
        {sheet.freeze && <FreezeLines panes={panes} />}
      </div>
      {children}
    </div>
  );
}

/** The thin dark lines Excel draws where panes are frozen. */
function FreezeLines({ panes }: { panes: readonly Pane[] }) {
  const main = panes.find((pane) => pane.key === 'main');
  if (!main) return null;
  return (
    <>
      {main.top > 0 && <div className={styles.freezeRow} style={{ top: main.top - 1 }} />}
      {main.left > 0 && <div className={styles.freezeCol} style={{ left: main.left - 1 }} />}
    </>
  );
}
