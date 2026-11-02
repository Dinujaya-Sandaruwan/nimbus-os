import { FileText, LayoutGrid, Minus, Plus, Rows3 } from 'lucide-react';
import { useMemo, useState, type MouseEvent } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { formatValue } from '../../shared/format/numberFormat';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import type { SheetViewMode } from '../../shared/model/sheet';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';
import { setWorkbookView, workbookViewOf } from '../../shared/store/view';

import {
  aggregate,
  DEFAULT_FIGURES,
  FIGURES,
  figureValue,
  type Aggregate,
  type FigureId,
} from './aggregate';
import styles from './StatusBar.module.css';
import { sliderAt, SLIDER_STEPS, zoomAt, zoomStep } from './zoom';
import { ZOOM_DIALOG } from './ZoomDialog';

const MODES = { enter: 'Enter', edit: 'Edit', point: 'Point' } as const;

/** The view buttons, in Excel's order. */
const VIEWS: { view: SheetViewMode; label: string; Icon: typeof FileText }[] = [
  { view: 'normal', label: 'Normal', Icon: LayoutGrid },
  { view: 'pageLayout', label: 'Page Layout', Icon: FileText },
  { view: 'pageBreakPreview', label: 'Page Break Preview', Icon: Rows3 },
];

/**
 * The bar along the bottom of the window, as Excel's: the cell mode at the
 * left; Average, Count and Sum of the selection (right-click to choose
 * others); then the view buttons and the zoom slider.
 */
export function StatusBar() {
  const store = useSheetsStore();
  const revision = useSheets((state) => state.revision);
  const mode = useSheets((state) => state.edit?.mode);
  const selection = useSheets((state) => state.selection);
  const engine = useSheets((state) => state.engine);
  const activeSheet = useSheets((state) => state.activeSheet);
  const [shown, setShown] = useState<ReadonlySet<FigureId>>(DEFAULT_FIGURES);

  const sheet = activeSheetOf({ engine, activeSheet });
  const figures = useMemo(
    () => aggregate(sheet, selection.ranges),
    // The sheet changes in place; the revision says when.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sheet, selection, revision],
  );
  const { workbook } = engine;
  const code = getStyle(
    workbook.styles,
    styleIdAt(sheet, selection.active.row, selection.active.col),
  ).numFmt;
  const show = (id: FigureId, value: number | undefined) => {
    if (value === undefined) return '';
    if (id === 'count' || id === 'numbers') return String(value);
    return formatValue(value, code, { dateSystem: workbook.date1904 ? 1904 : 1900 }).text;
  };

  const openMenu = (event: MouseEvent) => {
    const toggle = (id: FigureId) => () =>
      setShown((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    const entries: MenuEntry[] = [
      { type: 'header', label: 'Customize Status Bar' },
      { label: 'Cell Mode', checked: true, disabled: true, shortcut: MODES[mode ?? 'enter'] },
      { type: 'separator' },
      ...FIGURES.map(({ id, label }) => ({
        label,
        checked: shown.has(id),
        shortcut: show(id, figureValue(figures, id)),
        onSelect: toggle(id),
      })),
    ];
    openContextMenu(event, entries);
  };

  const zoom = sheet.zoom;
  const setZoom = (value: number) => store.getState().setZoom(value);
  return (
    <div className={styles.bar} role="status" aria-label="Status Bar" onContextMenu={openMenu}>
      <span className={styles.mode}>{mode ? MODES[mode] : 'Ready'}</span>
      <Figures figures={figures} shown={shown} show={show} />
      <div className={styles.views} role="group" aria-label="Views">
        {VIEWS.map(({ view, label, Icon }) => (
          <button
            key={view}
            type="button"
            className={styles.icon}
            aria-label={label}
            aria-pressed={workbookViewOf(sheet) === view}
            title={label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setWorkbookView(store, view)}
          >
            <Icon size={14} />
          </button>
        ))}
      </div>
      <div className={styles.zoom}>
        <button
          type="button"
          className={styles.icon}
          aria-label="Zoom Out"
          title="Zoom Out"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setZoom(zoomStep(zoom, -1))}
        >
          <Minus size={12} />
        </button>
        <input
          type="range"
          className={styles.slider}
          aria-label="Zoom"
          aria-valuetext={`${String(zoom)}%`}
          min={0}
          max={SLIDER_STEPS}
          step={0.5}
          value={sliderAt(zoom)}
          onChange={(event) => setZoom(zoomAt(Number(event.target.value)))}
          onPointerUp={() => store.getState().focus()}
        />
        <button
          type="button"
          className={styles.icon}
          aria-label="Zoom In"
          title="Zoom In"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setZoom(zoomStep(zoom, 1))}
        >
          <Plus size={12} />
        </button>
        <button
          type="button"
          className={styles.percent}
          title="Zoom level. Click to open the Zoom dialog box."
          onClick={() => store.getState().openDialog(ZOOM_DIALOG)}
        >
          {zoom}%
        </button>
      </div>
    </div>
  );
}

function Figures({
  figures,
  shown,
  show,
}: {
  figures: Aggregate;
  shown: ReadonlySet<FigureId>;
  show: (id: FigureId, value: number | undefined) => string;
}) {
  return (
    <div className={styles.figures}>
      {FIGURES.map(({ id, label }) => {
        const value = figureValue(figures, id);
        if (!shown.has(id) || value === undefined) return null;
        return (
          <span key={id} className={styles.figure}>
            {label}: {show(id, value)}
          </span>
        );
      })}
    </div>
  );
}
