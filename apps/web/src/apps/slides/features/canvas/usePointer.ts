/**
 * What the mouse does on the canvas: select, move, resize, turn, draw, crop
 * and marquee. Every drag is one undo step, however many moves it takes.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

import { newId } from '../../shared/model/ids';
import { findElement, leaves, moved, withBox } from '../../shared/model/tree';
import type {
  Crop,
  PictureElement,
  ShapeElement,
  SlideElement,
  TableElement,
} from '../../shared/model/types';
import { isLineGeometry } from '../../shared/render/geometry';
import { addElement, newShape, newTextBox, unionBox, type Store } from '../../shared/store/ops';
import { currentSurface, selectedElements } from '../../shared/store/store';

import { resizeBox, snapBox, snapTargets, type Box, type Guide, type SnapTargets } from './guides';
import { containsPoint, hitElement, lineEnds, type Point } from './hit';

export type CaretTarget = { x: number; y: number } | 'all' | 'end' | undefined;

export interface PointerExtras {
  guides: Guide[];
  marquee: Box | null;
  ghost: (Box & { line: boolean; flipH: boolean; flipV: boolean }) | null;
}

const NONE: PointerExtras = { guides: [], marquee: null, ghost: null };
const THRESHOLD = 4;
let sessions = 0;

function isTyped(element: SlideElement): element is ShapeElement {
  return element.kind === 'shape' && !isLineGeometry(element.geom.prst);
}

/** A text box or a text placeholder takes a first click as typing, like PowerPoint's. */
function typesOnFirstClick(element: SlideElement): boolean {
  return isTyped(element) && (!!element.txBox || !!element.ph);
}

/** Crop values for a picture whose box has become `box`, its image staying where it was. */
export function cropForBox(start: PictureElement, box: Box): Crop {
  const crop = start.crop ?? { l: 0, t: 0, r: 0, b: 0 };
  const fullW = start.w / Math.max(0.01, 1 - crop.l - crop.r);
  const fullH = start.h / Math.max(0.01, 1 - crop.t - crop.b);
  const fullX = start.x - crop.l * fullW;
  const fullY = start.y - crop.t * fullH;
  return {
    l: (box.x - fullX) / fullW,
    t: (box.y - fullY) / fullH,
    r: (fullX + fullW - box.x - box.w) / fullW,
    b: (fullY + fullH - box.y - box.h) / fullH,
  };
}

export function usePointer(
  store: Store,
  page: RefObject<HTMLElement | null>,
  scale: number,
  caretRef: RefObject<CaretTarget>,
) {
  const [extras, setExtras] = useState<PointerExtras>(NONE);
  const scaleRef = useRef(scale);
  useEffect(() => {
    scaleRef.current = scale;
  });

  const toSlide = useCallback(
    (event: { clientX: number; clientY: number }): Point => {
      const rect = page.current?.getBoundingClientRect();
      return {
        x: (event.clientX - (rect?.left ?? 0)) / scaleRef.current,
        y: (event.clientY - (rect?.top ?? 0)) / scaleRef.current,
      };
    },
    [page],
  );

  const track = useCallback(
    (
      down: ReactPointerEvent,
      onMove: (point: Point, event: PointerEvent, first: boolean) => void,
      onUp: (point: Point, event: PointerEvent, dragged: boolean) => void,
    ) => {
      const startX = down.clientX;
      const startY = down.clientY;
      let dragged = false;
      const move = (event: PointerEvent) => {
        const first = !dragged;
        if (first && Math.hypot(event.clientX - startX, event.clientY - startY) < THRESHOLD) return;
        dragged = true;
        onMove(toSlide(event), event, first);
      };
      const up = (event: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        setExtras(NONE);
        onUp(toSlide(event), event, dragged);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
    [toSlide],
  );

  const targetsWithout = useCallback(
    (ids: ReadonlySet<string>): SnapTargets => {
      const state = store.getState();
      const others = currentSurface(state).elements.filter(
        (element) =>
          !ids.has(element.id) && ![...leavesOf(element)].some((each) => ids.has(each.id)),
      );
      return snapTargets(others, state.deck.size);
    },
    [store],
  );

  const startMove = useCallback(
    (down: ReactPointerEvent, origin: Point, onClick?: (event: PointerEvent) => void) => {
      const state = store.getState();
      let starts = selectedElements(state);
      let ids = starts.map((each) => each.id);
      const key = `drag:${++sessions}`;
      const box = starts.length ? unionBox(starts) : null;
      const targets = targetsWithout(new Set(ids));
      track(
        down,
        (point, event, first) => {
          if (!box) return;
          if (first && (event.ctrlKey || event.metaKey)) {
            // Ctrl-drag leaves the original and drags a copy.
            const copies = starts.map((each) => copied(each));
            store.getState().setElements((elements) => [...elements, ...copies], 'Duplicate', key);
            store.getState().select(copies.map((copy) => copy.id));
            starts = copies;
            ids = copies.map((copy) => copy.id);
          }
          let dx = point.x - origin.x;
          let dy = point.y - origin.y;
          if (event.shiftKey) {
            if (Math.abs(dx) > Math.abs(dy)) dy = 0;
            else dx = 0;
          }
          const moving = { ...box, x: box.x + dx, y: box.y + dy };
          let guides: Guide[] = [];
          if (!event.altKey) {
            const snap = snapBox(moving, targets, 6 / scaleRef.current);
            dx += snap.dx;
            dy += snap.dy;
            guides = snap.guides;
          }
          const byId = new Map(starts.map((each) => [each.id, each]));
          store.getState().updateElements(
            ids,
            (element) => {
              const start = byId.get(element.id);
              return start ? moved(start, dx, dy) : element;
            },
            'Move',
            key,
          );
          setExtras({ guides, marquee: null, ghost: null });
        },
        (_point, event, dragged) => {
          if (!dragged) onClick?.(event);
        },
      );
    },
    [store, targetsWithout, track],
  );

  const startResize = useCallback(
    (down: ReactPointerEvent, sx: -1 | 0 | 1, sy: -1 | 0 | 1) => {
      const starts = selectedElements(store.getState());
      const first = starts[0];
      if (!first) return;
      const key = `drag:${++sessions}`;
      const single = starts.length === 1;
      const start = single
        ? { x: first.x, y: first.y, w: first.w, h: first.h, rot: first.rot ?? 0 }
        : { ...unionBox(starts), rot: 0 };
      const targets = targetsWithout(new Set(starts.map((each) => each.id)));
      const picture = single && first.kind === 'picture';
      track(
        down,
        (point, event) => {
          let at = point;
          let guides: Guide[] = [];
          const keep = (picture && !!(sx && sy)) !== event.shiftKey;
          if (!start.rot && !event.altKey && !keep) {
            const tolerance = 6 / scaleRef.current;
            const snap = snapBox({ x: point.x, y: point.y, w: 0, h: 0 }, targets, tolerance, {
              x: sx ? [point.x] : [],
              y: sy ? [point.y] : [],
            });
            at = { x: point.x + snap.dx, y: point.y + snap.dy };
            guides = snap.guides;
          }
          const box = resizeBox(start, sx, sy, at, keep, event.ctrlKey || event.metaKey);
          const byId = new Map(starts.map((each) => [each.id, each]));
          store.getState().updateElements(
            starts.map((each) => each.id),
            (element) => {
              const original = byId.get(element.id);
              if (!original) return element;
              if (single) return withBox(original, box);
              const fx = start.w ? box.w / start.w : 1;
              const fy = start.h ? box.h / start.h : 1;
              return withBox(original, {
                x: box.x + (original.x - start.x) * fx,
                y: box.y + (original.y - start.y) * fy,
                w: original.w * fx,
                h: original.h * fy,
              });
            },
            'Resize',
            key,
          );
          setExtras({ guides, marquee: null, ghost: null });
        },
        () => undefined,
      );
    },
    [store, targetsWithout, track],
  );

  const startRotate = useCallback(
    (down: ReactPointerEvent) => {
      const starts = selectedElements(store.getState());
      const first = starts[0];
      if (!first) return;
      const key = `drag:${++sessions}`;
      const box = unionBox(starts);
      const single = starts.length === 1;
      const cx = single ? first.x + first.w / 2 : box.x + box.w / 2;
      const cy = single ? first.y + first.h / 2 : box.y + box.h / 2;
      const angleAt = (point: Point) =>
        (Math.atan2(point.y - cy, point.x - cx) * 180) / Math.PI + 90;
      const startAngle = single ? (first.rot ?? 0) : angleAt(toSlide(down));
      track(
        down,
        (point, event) => {
          let angle = single ? angleAt(point) : angleAt(point) - startAngle;
          if (event.shiftKey) angle = Math.round(angle / 15) * 15;
          else if (single) {
            // Sticks at the square angles, so straight is easy to get back to.
            const square = Math.round(angle / 90) * 90;
            if (Math.abs(angle - square) < 3) angle = square;
          }
          const byId = new Map(starts.map((each) => [each.id, each]));
          store.getState().updateElements(
            starts.map((each) => each.id),
            (element) => {
              const start = byId.get(element.id);
              if (!start) return element;
              if (single)
                return {
                  ...start,
                  rot: ((angle % 360) + 360) % 360,
                  ...(start.ph ? { ownBox: true } : {}),
                };
              const radians = (angle * Math.PI) / 180;
              const ox = start.x + start.w / 2 - cx;
              const oy = start.y + start.h / 2 - cy;
              const nx = cx + ox * Math.cos(radians) - oy * Math.sin(radians);
              const ny = cy + ox * Math.sin(radians) + oy * Math.cos(radians);
              const next = moved(start, nx - start.w / 2 - start.x, ny - start.h / 2 - start.y);
              return { ...next, rot: ((((start.rot ?? 0) + angle) % 360) + 360) % 360 };
            },
            'Rotate',
            key,
          );
        },
        () => undefined,
      );
    },
    [store, toSlide, track],
  );

  const startLineEnd = useCallback(
    (down: ReactPointerEvent, end: 0 | 1) => {
      const start = selectedElements(store.getState())[0];
      if (!start) return;
      const [a, b] = lineEnds(start);
      const fixed = end === 0 ? b : a;
      const key = `drag:${++sessions}`;
      const targets = targetsWithout(new Set([start.id]));
      track(
        down,
        (point, event) => {
          let at = point;
          let guides: Guide[] = [];
          if (event.shiftKey) {
            // Square to the nearest 45 degrees.
            const dx = point.x - fixed.x;
            const dy = point.y - fixed.y;
            const step = Math.PI / 4;
            const angle = Math.round(Math.atan2(dy, dx) / step) * step;
            const length = Math.hypot(dx, dy);
            at = { x: fixed.x + length * Math.cos(angle), y: fixed.y + length * Math.sin(angle) };
          } else if (!event.altKey) {
            const snap = snapBox(
              { x: point.x, y: point.y, w: 0, h: 0 },
              targets,
              6 / scaleRef.current,
              {
                x: [point.x],
                y: [point.y],
              },
            );
            at = { x: point.x + snap.dx, y: point.y + snap.dy };
            guides = snap.guides;
          }
          const from = end === 0 ? at : fixed;
          const to = end === 0 ? fixed : at;
          store.getState().updateElements(
            [start.id],
            () => {
              const { rot: _rot, ...rest } = start;
              return {
                ...rest,
                x: Math.min(from.x, to.x),
                y: Math.min(from.y, to.y),
                w: Math.abs(to.x - from.x),
                h: Math.abs(to.y - from.y),
                flipH: from.x > to.x,
                flipV: from.y > to.y,
              };
            },
            'Move Line',
            key,
          );
          setExtras({ guides, marquee: null, ghost: null });
        },
        () => undefined,
      );
    },
    [store, targetsWithout, track],
  );

  /** Drags one side of a crop, with the image staying put. */
  const startCrop = useCallback(
    (down: ReactPointerEvent, sx: -1 | 0 | 1, sy: -1 | 0 | 1) => {
      const start = selectedElements(store.getState())[0];
      if (start?.kind !== 'picture') return;
      const key = `drag:${++sessions}`;
      const crop = start.crop ?? { l: 0, t: 0, r: 0, b: 0 };
      const fullW = start.w / Math.max(0.01, 1 - crop.l - crop.r);
      const fullH = start.h / Math.max(0.01, 1 - crop.t - crop.b);
      const fullX = start.x - crop.l * fullW;
      const fullY = start.y - crop.t * fullH;
      track(
        down,
        (point) => {
          const raw = resizeBox(
            { x: start.x, y: start.y, w: start.w, h: start.h, rot: 0 },
            sx,
            sy,
            point,
            false,
            false,
          );
          const x = Math.max(fullX, raw.x);
          const y = Math.max(fullY, raw.y);
          const box = {
            x,
            y,
            w: Math.min(fullX + fullW, raw.x + raw.w) - x,
            h: Math.min(fullY + fullH, raw.y + raw.h) - y,
          };
          store
            .getState()
            .updateElements(
              [start.id],
              () => ({ ...start, ...box, crop: cropForBox(start, box) }),
              'Crop',
              key,
            );
        },
        () => undefined,
      );
    },
    [store, track],
  );

  /** Inside a crop, a drag slides the image behind the frame. */
  const startCropPan = useCallback(
    (down: ReactPointerEvent, origin: Point) => {
      const start = selectedElements(store.getState())[0];
      if (start?.kind !== 'picture') return;
      const key = `drag:${++sessions}`;
      const crop = start.crop ?? { l: 0, t: 0, r: 0, b: 0 };
      const fullW = start.w / Math.max(0.01, 1 - crop.l - crop.r);
      const fullH = start.h / Math.max(0.01, 1 - crop.t - crop.b);
      track(
        down,
        (point) => {
          const dl = Math.min(crop.r, Math.max(-crop.l, -(point.x - origin.x) / fullW));
          const dt = Math.min(crop.b, Math.max(-crop.t, -(point.y - origin.y) / fullH));
          store.getState().updateElements(
            [start.id],
            () => ({
              ...start,
              crop: { l: crop.l + dl, r: crop.r - dl, t: crop.t + dt, b: crop.b - dt },
            }),
            'Crop',
            key,
          );
        },
        () => undefined,
      );
    },
    [store, track],
  );

  const startColumn = useCallback(
    (down: ReactPointerEvent, kind: 'col' | 'row', index: number) => {
      const start = selectedElements(store.getState())[0];
      if (start?.kind !== 'table') return;
      const key = `drag:${++sessions}`;
      const origin = toSlide(down);
      track(
        down,
        (point) => {
          store.getState().updateElements(
            [start.id],
            (): TableElement => {
              if (kind === 'col') {
                const delta = Math.max(12 - (start.cols[index] ?? 0), point.x - origin.x);
                const cols = start.cols.map((col, at) => (at === index ? col + delta : col));
                return { ...start, cols, w: cols.reduce((a, b) => a + b, 0), ownBox: !!start.ph };
              }
              const row = start.rows[index];
              const delta = Math.max(16 - (row?.h ?? 0), point.y - origin.y);
              const rows = start.rows.map((each, at) =>
                at === index ? { ...each, h: each.h + delta } : each,
              );
              return { ...start, rows, h: rows.reduce((a, b) => a + b.h, 0) };
            },
            'Resize Table',
            key,
          );
        },
        () => undefined,
      );
    },
    [store, toSlide, track],
  );

  const startMarquee = useCallback(
    (down: ReactPointerEvent, origin: Point, additive: boolean) => {
      const before = additive ? store.getState().selection : [];
      if (!additive) store.getState().select([]);
      track(
        down,
        (point) => {
          const box = {
            x: Math.min(origin.x, point.x),
            y: Math.min(origin.y, point.y),
            w: Math.abs(point.x - origin.x),
            h: Math.abs(point.y - origin.y),
          };
          setExtras({ guides: [], marquee: box, ghost: null });
          const state = store.getState();
          const inside = currentSurface(state).elements.filter(
            (element) =>
              element.x >= box.x &&
              element.y >= box.y &&
              element.x + element.w <= box.x + box.w &&
              element.y + element.h <= box.y + box.h,
          );
          state.select([...new Set([...before, ...inside.map((each) => each.id)])]);
        },
        () => undefined,
      );
    },
    [store, track],
  );

  const startDrawing = useCallback(
    (down: ReactPointerEvent, origin: Point) => {
      const drawing = store.getState().drawing;
      if (!drawing) return;
      const line = drawing.prst === 'line' || drawing.prst.includes('Connector');
      let box: Box | null = null;
      let flipH = false;
      let flipV = false;
      track(
        down,
        (point, event) => {
          let w = point.x - origin.x;
          let h = point.y - origin.y;
          if (event.shiftKey && !line) {
            const side = Math.max(Math.abs(w), Math.abs(h));
            w = Math.sign(w || 1) * side;
            h = Math.sign(h || 1) * side;
          }
          flipH = w < 0;
          flipV = h < 0;
          box = {
            x: Math.min(origin.x, origin.x + w),
            y: Math.min(origin.y, origin.y + h),
            w: Math.abs(w),
            h: Math.abs(h),
          };
          setExtras({ guides: [], marquee: null, ghost: { ...box, line, flipH, flipV } });
        },
        () => {
          const chosen = store.getState().drawing;
          store.getState().set({ drawing: null });
          if (!chosen) return;
          const placed: Box = box ?? {
            x: origin.x,
            y: origin.y,
            w: chosen.textBox ? 300 : line ? 144 : 144,
            h: chosen.textBox ? 36 : line ? 0 : 144,
          };
          if (chosen.textBox) {
            const element = newTextBox(store, { ...placed, h: Math.max(placed.h, 36) });
            addElement(store, element, 'Insert Text Box');
            caretRef.current = 'end';
            store.getState().setEditing({ id: element.id });
            return;
          }
          const shape = newShape(store, chosen.prst, chosen.name, placed);
          const element: ShapeElement = {
            ...shape,
            ...(flipH ? { flipH } : {}),
            ...(flipV ? { flipV } : {}),
            ...(line && shape.line
              ? {
                  line: {
                    ...shape.line,
                    ...(chosen.tail ? { tail: 'triangle' as const } : {}),
                    ...(chosen.head ? { head: 'triangle' as const } : {}),
                  },
                }
              : {}),
          };
          addElement(store, element, 'Insert Shape');
        },
      );
    },
    [caretRef, store, track],
  );

  const startEditing = useCallback(
    (
      element: SlideElement,
      event: { clientX: number; clientY: number; target: EventTarget | null },
    ) => {
      const state = store.getState();
      if (element.kind === 'table') {
        const cell = (event.target as Element | null)?.closest('[data-cell]');
        const [r, c] = (cell?.getAttribute('data-cell') ?? '0:0').split(':').map(Number);
        caretRef.current = { x: event.clientX, y: event.clientY };
        state.select([element.id]);
        store.getState().setEditing({ id: element.id, cell: [r ?? 0, c ?? 0] });
        return;
      }
      if (!isTyped(element)) return;
      caretRef.current = { x: event.clientX, y: event.clientY };
      state.select([element.id]);
      store.getState().setEditing({ id: element.id });
    },
    [caretRef, store],
  );

  const onPointerDown = useCallback(
    (event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      const state = store.getState();
      const target = event.target as Element;
      const handle = target.closest('[data-handle]')?.getAttribute('data-handle');
      if (handle) {
        event.preventDefault();
        if (handle === 'rotate') {
          startRotate(event);
          return;
        }
        if (handle === 'start' || handle === 'end') {
          startLineEnd(event, handle === 'start' ? 0 : 1);
          return;
        }
        if (handle === 'frame') {
          state.editor?.finish();
          startMove(event, toSlide(event));
          return;
        }
        if (handle.startsWith('col') || handle.startsWith('row')) {
          state.editor?.finish();
          startColumn(event, handle.startsWith('col') ? 'col' : 'row', Number(handle.slice(3)));
          return;
        }
        const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
        const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
        if (state.crop) {
          startCrop(event, sx, sy);
          return;
        }
        startResize(event, sx, sy);
        return;
      }
      const point = toSlide(event);
      if (state.drawing) {
        event.preventDefault();
        startDrawing(event, point);
        return;
      }
      state.editor?.finish();
      const fresh = store.getState();
      const tolerance = 5 / scaleRef.current;
      if (fresh.crop) {
        const cropped = fresh.selection[0]
          ? findElement(currentSurface(fresh).elements, fresh.selection[0])
          : undefined;
        if (cropped && containsPoint(cropped, point, 0)) {
          event.preventDefault();
          startCropPan(event, point);
          return;
        }
        fresh.set({ crop: null });
      }
      const surface = currentSurface(fresh);
      const hit = hitElement(surface.elements, point, tolerance);
      const additive = event.shiftKey || event.ctrlKey || event.metaKey;
      if (!hit) {
        event.preventDefault();
        startMarquee(event, point, additive);
        return;
      }
      event.preventDefault();
      if (event.shiftKey) {
        const has = fresh.selection.includes(hit.id);
        fresh.select(
          has ? fresh.selection.filter((id) => id !== hit.id) : [...fresh.selection, hit.id],
        );
        return;
      }
      if (additive && !fresh.selection.includes(hit.id)) {
        fresh.select([...fresh.selection, hit.id]);
        return;
      }
      // Within a group: its first click takes the group, the next takes a shape in it.
      let chosen = hit;
      let inner: SlideElement | undefined;
      if (hit.kind === 'group') {
        inner = hitElement([...leaves(hit.children)], point, tolerance);
        const insideAlready = [...leaves(hit.children)].some((child) =>
          fresh.selection.includes(child.id),
        );
        if (insideAlready && inner) chosen = inner;
      }
      const wasSelected = fresh.selection.includes(chosen.id);
      if (!wasSelected) fresh.select([chosen.id]);
      startMove(event, point, (up) => {
        if (additive) {
          const now = store.getState();
          now.select(now.selection.filter((id) => id !== chosen.id));
          return;
        }
        const now = store.getState();
        if (now.selection.length > 1) {
          now.select([chosen.id]);
          return;
        }
        if (chosen.kind === 'group') {
          if (wasSelected && inner) now.select([inner.id]);
          return;
        }
        if (chosen.kind === 'table' || wasSelected || typesOnFirstClick(chosen)) {
          startEditing(chosen, {
            clientX: up.clientX,
            clientY: up.clientY,
            target: document.elementFromPoint(up.clientX, up.clientY),
          });
        }
      });
    },
    [
      startColumn,
      startCrop,
      startCropPan,
      startDrawing,
      startEditing,
      startLineEnd,
      startMarquee,
      startMove,
      startResize,
      startRotate,
      store,
      toSlide,
    ],
  );

  const onDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      const state = store.getState();
      const point = toSlide(event);
      const surface = currentSurface(state);
      const tolerance = 5 / scaleRef.current;
      const hit = hitElement(surface.elements, point, tolerance);
      if (!hit) return;
      const target =
        hit.kind === 'group' ? hitElement([...leaves(hit.children)], point, tolerance) : hit;
      if (!target) return;
      if (target.kind === 'chart') state.set({ dialog: 'chartData' });
      else if (target.kind === 'picture') state.set({ crop: { id: target.id } });
      else
        startEditing(target, {
          clientX: event.clientX,
          clientY: event.clientY,
          target: event.target,
        });
    },
    [startEditing, store, toSlide],
  );

  return { extras, onPointerDown, onDoubleClick };
}

function* leavesOf(element: SlideElement): Generator<SlideElement> {
  yield element;
  if (element.kind === 'group') for (const child of element.children) yield* leavesOf(child);
}

function copied(element: SlideElement): SlideElement {
  const { ph: _ph, ownBox: _own, ...rest } = element;
  const copy = { ...rest, id: newId() } as SlideElement;
  if (copy.kind === 'group') copy.children = copy.children.map(copied);
  return copy;
}
