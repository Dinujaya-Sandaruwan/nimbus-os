/**
 * The Crop tool: drag a box (or click for the whole canvas), adjust it by
 * its handles or drag it about, then Enter or double-click to crop. The
 * box may reach past the canvas, which then grows.
 */
import { cropImage } from '../engine/image-ops';
import { rectFromPoints, type Point, type Rect } from '../engine/pixels';
import type { Studio } from '../state/store';
import { dragRect } from './select';
import type { Tool, ToolApi, ToolPointer } from './types';

const HIT = 7;

function cropRect(state: Pick<Studio, 'interaction'>): Rect | null {
  return state.interaction?.kind === 'crop' ? state.interaction.rect : null;
}

/** Handle positions as fractions of the box: corners then edge midpoints. */
const HANDLES: Point[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: 0.5, y: 0 },
  { x: 1, y: 0.5 },
  { x: 0.5, y: 1 },
  { x: 0, y: 0.5 },
];

type Hit = { kind: 'handle'; index: number } | { kind: 'inside' } | { kind: 'outside' };

function hitTest(state: Studio, rect: Rect, p: ToolPointer): Hit {
  const { zoom, x, y } = state.view;
  for (let index = 0; index < HANDLES.length; index++) {
    const h = HANDLES[index];
    if (!h) continue;
    const sx = (rect.x + rect.width * h.x) * zoom + x;
    const sy = (rect.y + rect.height * h.y) * zoom + y;
    if (Math.hypot(sx - p.screen.x, sy - p.screen.y) <= HIT) return { kind: 'handle', index };
  }
  const inside =
    p.point.x >= rect.x &&
    p.point.y >= rect.y &&
    p.point.x <= rect.x + rect.width &&
    p.point.y <= rect.y + rect.height;
  return inside ? { kind: 'inside' } : { kind: 'outside' };
}

/** Rounds a box to whole pixels, keeping it at least one pixel big. */
function whole(rect: Rect): Rect {
  const x0 = Math.round(rect.x);
  const y0 = Math.round(rect.y);
  const x1 = Math.round(rect.x + rect.width);
  const y1 = Math.round(rect.y + rect.height);
  return { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
}

/** Makes a box `ratio` (width ÷ height) wide, anchored at `anchor`. */
function withRatio(rect: Rect, ratio: number, anchor: Point): Rect {
  let { width, height } = rect;
  if (width / height > ratio) height = width / ratio;
  else width = height * ratio;
  const x = anchor.x > rect.x ? anchor.x - width : anchor.x;
  const y = anchor.y > rect.y ? anchor.y - height : anchor.y;
  return { x, y, width, height };
}

/** Drags one handle, the opposite side staying put. */
export function resizeCrop(rect: Rect, index: number, to: Point, ratio: number | null): Rect {
  const h = HANDLES[index];
  if (!h) return rect;
  let x0 = rect.x;
  let y0 = rect.y;
  let x1 = rect.x + rect.width;
  let y1 = rect.y + rect.height;
  if (h.x === 0) x0 = to.x;
  if (h.x === 1) x1 = to.x;
  if (h.y === 0) y0 = to.y;
  if (h.y === 1) y1 = to.y;
  let next = rectFromPoints({ x: x0, y: y0 }, { x: x1, y: y1 });
  if (ratio && h.x !== 0.5 && h.y !== 0.5) {
    const anchor = {
      x: h.x === 0 ? rect.x + rect.width : rect.x,
      y: h.y === 0 ? rect.y + rect.height : rect.y,
    };
    next = withRatio(next, ratio, anchor);
  } else if (ratio && h.x === 0.5) {
    const width = next.height * ratio;
    next = { ...next, x: rect.x + rect.width / 2 - width / 2, width };
  } else if (ratio) {
    const height = next.width / ratio;
    next = { ...next, y: rect.y + rect.height / 2 - height / 2, height };
  }
  return whole(next);
}

export function commitCrop(api: ToolApi): void {
  const state = api.store.getState();
  const rect = cropRect(state);
  if (!rect) return;
  state.setInteraction(null);
  const { doc } = state;
  if (rect.x === 0 && rect.y === 0 && rect.width === doc.width && rect.height === doc.height)
    return;
  state.commit('Crop', cropImage(doc, rect, state.settings.crop.deletePixels));
}

export const cropTool: Tool = {
  cursor: (state, p) => {
    const rect = cropRect(state);
    if (!rect || !p) return 'crosshair';
    const hit = hitTest(state, rect, p);
    if (hit.kind === 'handle') {
      return (
        [
          'nwse-resize',
          'nesw-resize',
          'nwse-resize',
          'nesw-resize',
          'ns-resize',
          'ew-resize',
          'ns-resize',
          'ew-resize',
        ][hit.index] ?? 'crosshair'
      );
    }
    return hit.kind === 'inside' ? 'move' : 'crosshair';
  },
  down: (api, start) => {
    const { store } = api;
    const state = store.getState();
    const current = cropRect(state);
    const ratio = state.settings.crop.ratio;
    const set = (rect: Rect) => store.getState().setInteraction({ kind: 'crop', rect });
    if (current) {
      const hit = hitTest(state, current, start);
      if (hit.kind === 'inside' && start.detail >= 2) {
        commitCrop(api);
        return null;
      }
      if (hit.kind === 'handle') {
        const handle = HANDLES[hit.index] ?? { x: 0, y: 0 };
        const from = {
          x: current.x + current.width * handle.x,
          y: current.y + current.height * handle.y,
        };
        // Shift keeps the box's current proportions.
        const keep = current.width / current.height;
        return {
          move: (p) => {
            const to = {
              x: from.x + p.point.x - start.point.x,
              y: from.y + p.point.y - start.point.y,
            };
            set(resizeCrop(current, hit.index, to, p.shift ? keep : ratio));
          },
        };
      }
      if (hit.kind === 'inside') {
        return {
          move: (p) =>
            set(
              whole({
                ...current,
                x: current.x + p.point.x - start.point.x,
                y: current.y + p.point.y - start.point.y,
              }),
            ),
        };
      }
    }
    let dragged = false;
    return {
      move: (p) => {
        dragged = true;
        let rect = dragRect(start, p, p.shift, p.alt);
        if (ratio) rect = withRatio(rect, ratio, start.point);
        set(whole(rect));
      },
      up: () => {
        // A click shows the box around the whole canvas, ready to adjust.
        if (dragged) return;
        const { doc } = store.getState();
        set({ x: 0, y: 0, width: doc.width, height: doc.height });
      },
    };
  },
  commit: commitCrop,
  cancel: (api) => api.store.getState().setInteraction(null),
  deactivate: (api) => {
    if (cropRect(api.store.getState())) api.store.getState().setInteraction(null);
  },
};
