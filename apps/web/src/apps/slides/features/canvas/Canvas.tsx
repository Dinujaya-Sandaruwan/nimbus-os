/** The slide being edited, zoomed, with everything the mouse does to it. */
import { useCallback, useEffect, useRef, type MouseEvent as ReactMouseEvent } from 'react';

import { TextEditor } from '../../shared/editor/TextEditor';
import { emptyText } from '../../shared/model/defaults';
import { findElement } from '../../shared/model/tree';
import type {
  Para,
  ShapeElement,
  Slide,
  SlideElement,
  TableCell,
  TableElement,
  TextBody,
} from '../../shared/model/types';
import { SlideContent } from '../../shared/render/SlideView';
import { cellLook, cellText } from '../../shared/render/table';
import { inRange, type Store } from '../../shared/store/ops';
import { currentSurface, useSlides, useSlidesApi } from '../../shared/store/store';

import styles from './Canvas.module.css';
import { canvasKeyDown } from './keys';
import { SelectionOverlay } from './SelectionOverlay';
import { useFit } from './useFit';
import { usePointer, type CaretTarget } from './usePointer';

let sessions = 0;

/** The click number of each animated element, as the Animations tab marks them. */
function orderBadges(animations: Slide['animations']): { target: string; label: string }[] {
  const seen = new Map<string, string>();
  let click = 0;
  for (const animation of animations ?? []) {
    if (animation.trigger === 'click') click += 1;
    const label = String(click);
    const had = seen.get(animation.target);
    if (had === undefined) seen.set(animation.target, label);
    else if (!had.split(',').includes(label)) seen.set(animation.target, `${had},${label}`);
  }
  return [...seen].map(([target, label]) => ({ target, label }));
}

function withParas(
  text: TextBody | undefined,
  paras: Para[],
  fit: { fontScale?: number },
): TextBody {
  const base = text ?? emptyText();
  const body = { ...base.body };
  if (fit.fontScale !== undefined) {
    if (fit.fontScale < 1) body.fontScale = fit.fontScale;
    else delete body.fontScale;
  }
  return { ...base, body, paras };
}

function writeCell(
  table: TableElement,
  row: number,
  col: number,
  cell: Partial<TableCell>,
): TableElement {
  return {
    ...table,
    rows: table.rows.map((each, r) =>
      r === row
        ? {
            ...each,
            cells: each.cells.map((other, c) => (c === col ? { ...other, ...cell } : other)),
          }
        : each,
    ),
  };
}

/** The next cell for Tab, with a new row past the last. */
function moveCell(
  store: Store,
  table: TableElement,
  row: number,
  col: number,
  back: boolean,
  caret: { current: CaretTarget },
): void {
  const cols = table.cols.length;
  let r = row;
  let c = col + (back ? -1 : 1);
  if (c >= cols) {
    c = 0;
    r += 1;
  } else if (c < 0) {
    c = cols - 1;
    r -= 1;
  }
  if (r < 0) return;
  if (r >= table.rows.length) {
    const height = table.rows[table.rows.length - 1]?.h ?? 37;
    store.getState().updateElements(
      [table.id],
      (element) =>
        element.kind === 'table'
          ? {
              ...element,
              h: element.h + height,
              rows: [
                ...element.rows,
                { h: height, cells: Array.from({ length: cols }, () => ({ text: emptyText() })) },
              ],
            }
          : element,
      'Insert Row',
    );
  }
  caret.current = 'all';
  store.getState().setEditing({ id: table.id, cell: [r, c] });
}

export function Canvas({
  onContextMenu,
  badges = false,
}: {
  onContextMenu: (event: ReactMouseEvent) => void;
  /** Whether to show each animated element's click number. */
  badges?: boolean;
}) {
  const store = useSlidesApi();
  const viewport = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const caretRef = useRef<CaretTarget>(undefined);
  const session = useRef(0);

  const deck = useSlides((state) => state.deck);
  const surface = useSlides(currentSurface);
  const selection = useSlides((state) => state.selection);
  const editing = useSlides((state) => state.editing);
  const crop = useSlides((state) => state.crop);
  const zoom = useSlides((state) => state.zoom);
  const fitScale = useSlides((state) => state.fitScale);
  const drawing = useSlides((state) => state.drawing);
  const cellRange = useSlides((state) => state.cellRange);
  const scale = zoom === 'fit' ? fitScale : zoom;

  useFit(viewport, store);
  const { extras, onPointerDown, onDoubleClick } = usePointer(store, page, scale, caretRef);

  useEffect(() => {
    if (editing) session.current = ++sessions;
  }, [editing]);

  // Ctrl and the wheel zoom, as they do everywhere. React's wheel handler is passive, so this isn't one.
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const state = store.getState();
      const current = state.zoom === 'fit' ? state.fitScale : state.zoom;
      const next = Math.min(4, Math.max(0.1, current * Math.exp(-event.deltaY * 0.002)));
      state.setZoom(next);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [store]);

  const finish = useCallback(() => {
    store.getState().setEditing(null);
  }, [store]);

  const key = (id: string) => `text:${id}:${session.current}`;

  const textSlot = (element: ShapeElement) => {
    if (editing?.id !== element.id || editing.cell) return undefined;
    return (
      <TextEditor
        key={element.id}
        deck={deck}
        surface={surface}
        ph={element.ph}
        text={element.text ?? emptyText()}
        caret={caretRef.current}
        onDone={finish}
        onChange={(paras, fit) =>
          store.getState().updateElements(
            [element.id],
            (current) => {
              if (current.kind !== 'shape') return current;
              const next: ShapeElement = { ...current, text: withParas(current.text, paras, fit) };
              const autofit = current.text?.body.autofit;
              if (autofit === 'resize' && fit.contentHeight !== undefined)
                next.h = fit.contentHeight;
              return next;
            },
            'Typing',
            key(element.id),
          )
        }
      />
    );
  };

  const cellSlot = (element: SlideElement, r: number, c: number, cell: TableCell) => {
    if (element.kind !== 'table' || editing?.id !== element.id) return undefined;
    if (editing.cell?.[0] !== r || editing.cell[1] !== c) return undefined;
    return (
      <TextEditor
        key={`${element.id}:${r}:${c}`}
        deck={deck}
        surface={surface}
        text={cellText(cell, cellLook(element, r, c))}
        noFit
        caret={caretRef.current}
        style={{ position: 'static', padding: '3.6px 7.2px', height: 'auto' }}
        onDone={finish}
        onTab={(back) => moveCell(store, element, r, c, back, caretRef)}
        onChange={(paras, fit) =>
          store.getState().updateElements(
            [element.id],
            (current) => {
              if (current.kind !== 'table') return current;
              const body = current.rows[r]?.cells[c]?.text;
              const next = writeCell(current, r, c, { text: { ...(body ?? emptyText()), paras } });
              // A row grows to hold what's typed in it.
              const row = next.rows[r];
              const needed = fit.contentHeight ?? 0;
              if (!row || needed + 4 <= row.h) return next;
              const rows = next.rows.map((each, index) =>
                index === r ? { ...each, h: needed + 4 } : each,
              );
              return { ...next, rows, h: rows.reduce((sum, each) => sum + each.h, 0) };
            },
            'Typing',
            key(`${element.id}:${r}:${c}`),
          )
        }
      />
    );
  };

  const selected = selection.flatMap((id) => findElement(surface.elements, id) ?? []);

  return (
    <div
      ref={viewport}
      className={styles.viewport}
      data-drawing={drawing ? 'true' : undefined}
      data-canvas="true"
      tabIndex={-1}
      onPointerDown={(event) => {
        store.getState().set({ region: 'canvas' });
        onPointerDown(event);
        // Keys go to the canvas, unless the press went to the text being typed in.
        if (!(event.target as Element).closest('[data-text-editor]'))
          viewport.current?.focus({ preventScroll: true });
      }}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      onKeyDown={(event) => {
        if (canvasKeyDown(event, store, caretRef)) event.preventDefault();
      }}
    >
      <div className={styles.inner}>
        <div
          ref={page}
          className={styles.page}
          style={{ width: deck.size.w * scale, height: deck.size.h * scale }}
        >
          <div className={styles.scaled} style={{ transform: `scale(${scale})` }}>
            <SlideContent
              deck={deck}
              surface={surface}
              editing
              number={deck.slides.findIndex((slide) => slide.id === surface.id) + 1}
              textSlot={textSlot}
              cellSlot={cellSlot}
              isCellSelected={(element, r, c) =>
                cellRange?.id === element.id && inRange(cellRange, r, c)
              }
            />
          </div>
          <SelectionOverlay
            deck={deck}
            surface={surface}
            selected={selected}
            editingId={editing?.id ?? null}
            cropId={crop?.id ?? null}
            scale={scale}
            extras={extras}
            active={!crop}
          />
          {badges && 'animations' in surface && (
            <div className={styles.badges} aria-hidden="true">
              {orderBadges(surface.animations).map(({ target, label }) => {
                const element = findElement(surface.elements, target);
                if (!element) return null;
                return (
                  <span
                    key={target}
                    className={styles.badge}
                    style={{ left: element.x * scale, top: element.y * scale }}
                  >
                    {label}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
