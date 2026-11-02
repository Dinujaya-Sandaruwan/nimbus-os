import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import type { CellDecorator, GridGeometry, GridOverlay, Rect } from '../../shared/grid/contracts';
import type { LineAxis } from '../../shared/store/sizing';
import { sheetAxes } from '../../shared/layout/axes';
import { MAX_COLS, MAX_ROWS } from '../../shared/model/address';
import { navigateByKey } from '../../shared/store/navigate';
import { isWholeColumns, isWholeRows, type Selection } from '../../shared/store/selection';
import { showsHeadings } from '../../shared/store/view';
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
import { pressCells, pressCorner, pressHeaders, type CellPointerDown } from './pointer';
import { alongStrip, boundaryAt, dragBoundary, fitBoundary, type ResizeDrag } from './resizing';
import { ResizeGuide } from './ResizeGuide';
import { panesOf, paneCols, paneRows, type Pane } from './panes';
import { clampScroll } from './scrolling';
import { VerticalScrollbar } from './Scrollbar';
import { SelectionLayer } from './SelectionLayer';
import { scrollSplit } from './split';
import { SplitBars } from './SplitBars';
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
  /**
   * Called when the cells are pressed, before the grid selects; returning a
   * drag takes the gesture over, as pointing at cells in a formula does.
   */
  onCellPointerDown?: CellPointerDown;
  /** Drawn over the whole grid, as the cell editor is, given where things are. */
  children?: ReactNode | ((geometry: GridGeometry) => ReactNode);
  /** The cell area, for features that measure against it. */
  cellsRef?: RefObject<HTMLDivElement | null>;
}

/** Scrolls with the wheel, or zooms with Ctrl, as Excel does. */
function wheel(store: SheetsStore, event: WheelEvent, area: HTMLElement) {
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
  const split = sheet.freeze ? null : sheet.split;
  if (split) {
    // A split window scrolls the panes under the pointer: the top ones down, the left across.
    const rect = area.getBoundingClientRect();
    const overLeft = event.clientX - rect.left < split.x;
    const overTop = event.clientY - rect.top < split.y;
    scrollSplit(store, overLeft ? dx : 0, overTop ? dy : 0);
    if (overLeft) dx = 0;
    if (overTop) dy = 0;
  }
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
  onCellPointerDown,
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
  const selection = useSheets((state) => state.selection);
  const fonts = useFontsLoaded();
  const [resize, setResize] = useState<ResizeDrag | null>(null);
  const own = useRef<HTMLDivElement>(null);
  const cells = cellsRef ?? own;

  const axes = sheetAxes(sheet, layout);
  const scale = sheet.zoom / 100;
  const panes = panesOf(sheet, axes, scroll, viewport.width, viewport.height);
  const lastRow = panes.reduce((last, pane) => Math.max(last, paneRows(pane, axes).last), 0);
  const headings = showsHeadings(sheet);
  const headWidth = headings ? rowHeaderWidth(lastRow, scale) : 0;
  const headHeight = headings ? columnHeaderHeight(scale) : 0;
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
    const listener = (event: WheelEvent) => wheel(store, event, element);
    element.addEventListener('wheel', listener, { passive: false });
    store.getState().set({ focus: () => element.focus({ preventScroll: true }) });
    return () => element.removeEventListener('wheel', listener);
  }, [store, cells]);

  const drawnOverlays = useMemo(() => [SelectionLayer, ...overlays], [overlays]);
  const colState = colHeaderState ?? ((col: number) => headerState(selection, col, 'cols'));
  const rowState = rowHeaderState ?? ((row: number) => headerState(selection, row, 'rows'));
  const area = () => cells.current;
  const geometry: GridGeometry = {
    scale,
    cells: { left: headWidth, top: headHeight, width: viewport.width, height: viewport.height },
    rect: (range): Rect => {
      const holds = (each: Pane) =>
        range.top >= each.rowMin &&
        range.top <= each.rowMax &&
        range.left >= each.colMin &&
        range.left <= each.colMax;
      const shows = (each: Pane) => {
        const rows = paneRows(each, axes);
        const cols = paneCols(each, axes);
        return (
          range.top >= rows.first &&
          range.top <= rows.last &&
          range.left >= cols.first &&
          range.left <= cols.last
        );
      };
      // Split panes each hold the whole sheet: the main one showing the cell wins.
      const order = [...panes].reverse();
      const pane =
        order.find((each) => holds(each) && shows(each)) ??
        order.find(holds) ??
        panes[panes.length - 1];
      const x = axes.cols.offset(range.left);
      const y = axes.rows.offset(range.top);
      return {
        left: headWidth + (pane ? pane.left - pane.originX : 0) + x,
        top: headHeight + (pane ? pane.top - pane.originY : 0) + y,
        width: axes.cols.offset(range.right + 1) - x,
        height: axes.rows.offset(range.bottom + 1) - y,
      };
    },
  };

  /** Header strip handlers that drag a boundary, AutoFit on double-click and show the resize cursor. */
  const boundary = (axis: LineAxis, props: HTMLAttributes<HTMLDivElement> | undefined) => ({
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      props?.onPointerMove?.(event);
      const strip = event.currentTarget;
      const hit = event.buttons === 0 && boundaryAt(store, axis, alongStrip(event, strip, axis));
      strip.style.cursor = hit ? (axis === 'cols' ? 'col-resize' : 'row-resize') : '';
    },
    onDoubleClick: (event: MouseEvent<HTMLDivElement>) => {
      props?.onDoubleClick?.(event);
      const hit = boundaryAt(store, axis, alongStrip(event, event.currentTarget, axis));
      if (hit) fitBoundary(store, axis, hit.index);
    },
  });
  /** A press on a boundary starts dragging it, before the headers would select. */
  const grab = (axis: LineAxis, event: PointerEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.button !== 0) return false;
    const hit = boundaryAt(store, axis, alongStrip(event, event.currentTarget, axis));
    if (!hit) return false;
    event.preventDefault();
    dragBoundary(store, axis, hit, event, setResize);
    return true;
  };

  const top = (pane: Pane) => pane.top === 0;
  const left = (pane: Pane) => pane.left === 0;
  return (
    <div
      className={styles.grid}
      data-headings={headings ? undefined : 'off'}
      style={{
        gridTemplateColumns: `${headWidth}px minmax(0, 1fr) auto`,
        gridTemplateRows: `${headHeight}px minmax(0, 1fr)`,
      }}
    >
      <div
        className={styles.corner}
        {...cornerProps}
        onPointerDown={(event) => {
          cornerProps?.onPointerDown?.(event);
          const element = area();
          if (!event.defaultPrevented && element && event.button === 0) {
            event.preventDefault();
            pressCorner(store, element);
          }
        }}
      />
      <div
        className={styles.colHeads}
        {...colHeaderProps}
        {...boundary('cols', colHeaderProps)}
        onPointerDown={(event) => {
          colHeaderProps?.onPointerDown?.(event);
          if (grab('cols', event)) return;
          const element = area();
          if (element) pressHeaders(store, element, event, 'cols');
        }}
      >
        <ColumnHeaders axes={axes} panes={panes.filter(top)} fontSize={headFont} state={colState} />
      </div>
      <div className={styles.vscroll}>
        <VerticalScrollbar />
      </div>
      <div
        className={styles.rowHeads}
        {...rowHeaderProps}
        {...boundary('rows', rowHeaderProps)}
        onPointerDown={(event) => {
          rowHeaderProps?.onPointerDown?.(event);
          if (grab('rows', event)) return;
          const element = area();
          if (element) pressHeaders(store, element, event, 'rows');
        }}
      >
        <RowHeaders axes={axes} panes={panes.filter(left)} fontSize={headFont} state={rowState} />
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
        onPointerDown={(event) => {
          cellProps?.onPointerDown?.(event);
          const element = area();
          if (element) pressCells(store, element, event, onCellPointerDown);
        }}
        onKeyDown={(event) => {
          cellProps?.onKeyDown?.(event);
          if (!event.defaultPrevented && navigateByKey(store, event)) event.preventDefault();
        }}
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
            overlays={drawnOverlays}
            revisions={revisions}
            revision={revision}
            fonts={fonts}
          />
        ))}
        {sheet.freeze && <FreezeLines panes={panes} />}
        {!sheet.freeze && sheet.split && <SplitBars split={sheet.split} />}
      </div>
      {typeof children === 'function' ? children(geometry) : children}
      {resize && (
        <ResizeGuide drag={resize} head={{ width: headWidth, height: headHeight }} scale={scale} />
      )}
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

/** How a row or column header shows for the selection: picked whole, crossed by it, or neither. */
function headerState(selection: Selection, index: number, kind: 'rows' | 'cols'): HeaderState {
  let state: HeaderState = 'none';
  for (const range of selection.ranges) {
    const inside =
      kind === 'cols'
        ? index >= range.left && index <= range.right
        : index >= range.top && index <= range.bottom;
    if (!inside) continue;
    if (kind === 'cols' ? isWholeColumns(range) : isWholeRows(range)) return 'full';
    state = 'near';
  }
  return state;
}
