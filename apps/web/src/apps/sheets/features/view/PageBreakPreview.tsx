import { useMemo, useState, type PointerEvent } from 'react';

import type { PaneGeometry } from '../../shared/grid/contracts';
import { pageNumber, pagesOf, type PageBand } from '../../shared/layout/pages';
import { moveBreak, type BreakAxis } from '../../shared/store/pageBreaks';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import styles from './PageBreakPreview.module.css';

interface Drag {
  axis: BreakAxis;
  /** Where the break goes, in the pane's pixels. */
  at: number;
}

/** The bands showing in a span of the pane, with their index among all. */
function showing(bands: readonly PageBand[], span: { first: number; last: number }) {
  return bands
    .map((band, index) => ({ band, index }))
    .filter(({ band }) => band.last >= span.first && band.first <= span.last);
}

/**
 * Page Break Preview: what doesn't print greyed, each page outlined in
 * blue with its number in grey across it, and the breaks between pages
 * draggable. A GridOverlay, drawn only while the sheet is in that view.
 */
export function PageBreakPreview({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  const revision = useSheets((state) => state.revision);
  const { sheet, axes } = pane;
  const active = sheet.view === 'pageBreakPreview';
  const pages = useMemo(
    () => (active ? pagesOf(sheet) : null),
    // The sheet changes in place; the revision says when sizes or contents did.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, sheet, revision],
  );
  const [drag, setDrag] = useState<Drag | null>(null);
  if (!active) return null;
  if (!pages) return <div className={styles.outside} style={{ inset: 0 }} />;

  const area = pane.rect(pages.area);
  const rows = showing(pages.rows, pane.rows);
  const cols = showing(pages.cols, pane.cols);
  // The sheet pixel at the pane's left and top, to turn pointer positions into rows and columns.
  const originX = -pane.x(0);
  const originY = -pane.y(0);

  const press = (event: PointerEvent<HTMLDivElement>, axis: BreakAxis, from: number) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const line = event.currentTarget;
    const box = line.parentElement?.getBoundingClientRect();
    if (!box) return;
    line.setPointerCapture(event.pointerId);
    const at = (move: { clientX: number; clientY: number }) =>
      axis === 'rows' ? move.clientY - box.top : move.clientX - box.left;
    setDrag({ axis, at: at(event) });
    const onMove = (move: globalThis.PointerEvent) => setDrag({ axis, at: at(move) });
    const onUp = (up: globalThis.PointerEvent) => {
      line.removeEventListener('pointermove', onMove);
      line.removeEventListener('pointerup', onUp);
      line.removeEventListener('pointercancel', onUp);
      setDrag(null);
      if (up.type === 'pointercancel') return;
      const position = at(up);
      const axis1 = axis === 'rows' ? axes.rows : axes.cols;
      // The break lands on the nearest boundary between rows or columns.
      const index = axis1.indexAt(position + (axis === 'rows' ? originY : originX));
      const start = axis1.offset(index);
      const near = position + (axis === 'rows' ? originY : originX) - start;
      const to = near > axis1.size(index) / 2 ? index + 1 : index;
      const first = axis === 'rows' ? pages.area.top : pages.area.left;
      const last = axis === 'rows' ? pages.area.bottom : pages.area.right;
      moveBreak(store, axis, from, to <= first || to > last ? null : to);
    };
    line.addEventListener('pointermove', onMove);
    line.addEventListener('pointerup', onUp);
    line.addEventListener('pointercancel', onUp);
  };

  const label = Math.max(12, Math.round(60 * pane.scale));
  return (
    <>
      <div
        className={styles.outside}
        style={{ left: 0, top: 0, width: pane.width, height: Math.max(0, area.top) }}
      />
      <div
        className={styles.outside}
        style={{
          left: 0,
          top: area.top + area.height,
          width: pane.width,
          height: Math.max(0, pane.height - area.top - area.height),
        }}
      />
      <div
        className={styles.outside}
        style={{ left: 0, top: area.top, width: Math.max(0, area.left), height: area.height }}
      />
      <div
        className={styles.outside}
        style={{
          left: area.left + area.width,
          top: area.top,
          width: Math.max(0, pane.width - area.left - area.width),
          height: area.height,
        }}
      />
      {rows.flatMap(({ band: rowBand, index: r }) =>
        cols.map(({ band: colBand, index: c }) => {
          const left = pane.x(colBand.first);
          const top = pane.y(rowBand.first);
          return (
            <div
              key={`${String(r)}:${String(c)}`}
              className={styles.page}
              style={{
                left,
                top,
                width: pane.x(colBand.last + 1) - left,
                height: pane.y(rowBand.last + 1) - top,
                fontSize: label,
              }}
            >
              Page {pageNumber(pages, r, c)}
            </div>
          );
        }),
      )}
      <div
        className={styles.border}
        style={{
          left: area.left - 1,
          top: area.top - 1,
          width: area.width + 2,
          height: area.height + 2,
        }}
      />
      {rows
        .filter(({ index }) => index > 0)
        .map(({ band }) => (
          <div
            key={`r${String(band.first)}`}
            className={`${styles.break} ${styles.row} ${band.manual ? styles.manual : ''}`}
            style={{ left: area.left, width: area.width, top: pane.y(band.first) }}
            role="separator"
            aria-label={`Page break above row ${String(band.first + 1)}`}
            onPointerDown={(event) => press(event, 'rows', band.first)}
          />
        ))}
      {cols
        .filter(({ index }) => index > 0)
        .map(({ band }) => (
          <div
            key={`c${String(band.first)}`}
            className={`${styles.break} ${styles.col} ${band.manual ? styles.manual : ''}`}
            style={{ top: area.top, height: area.height, left: pane.x(band.first) }}
            role="separator"
            aria-label={`Page break left of column ${String(band.first + 1)}`}
            onPointerDown={(event) => press(event, 'cols', band.first)}
          />
        ))}
      {drag && (
        <div
          className={styles.ghost}
          style={
            drag.axis === 'rows'
              ? { left: area.left, width: area.width, top: drag.at - 1, height: 3 }
              : { top: area.top, height: area.height, left: drag.at - 1, width: 3 }
          }
        />
      )}
    </>
  );
}
