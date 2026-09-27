/**
 * Free Transform: a box around the layer (or the selected pixels) whose
 * handles scale, whose outside rotates and whose inside moves. Ctrl-drag a
 * corner distorts, Ctrl-drag an edge skews, Ctrl+Alt+Shift gives
 * perspective. Enter applies, Escape puts everything back.
 */
import { isRaster, type RasterLayer } from '../engine/document';
import type { Point } from '../engine/pixels';
import {
  distortQuad,
  perspectiveQuad,
  quadAngle,
  quadCentre,
  quadContains,
  rectToQuad,
  rotateQuad,
  scaleQuad,
  skewQuad,
  translateQuad,
  wholeTranslation,
  type Quad,
} from '../engine/quad';
import {
  finishTransform,
  layerContent,
  liftSelection,
  placePixels,
} from '../engine/transform-layer';
import type { TransformState } from '../state/interaction';
import { activeLayer, type Studio } from '../state/store';
import { offerRasterize } from './target';
import { notify, type Tool, type ToolApi, type ToolPointer } from './types';

/** Past this many pixels the live preview samples nearest-neighbour. */
const FAST_PREVIEW = 1_500_000;
const HIT = 7;

export function transforming(state: Pick<Studio, 'interaction'>): TransformState | null {
  return state.interaction?.kind === 'transform' ? state.interaction : null;
}

/** Why the active layer can't be transformed, or the layer. */
function transformable(api: ToolApi): RasterLayer | null {
  const state = api.store.getState();
  const layer = activeLayer(state);
  if (!layer) {
    notify(api, 'Select a layer to transform.');
    return null;
  }
  if (!layer.visible) {
    notify(api, 'The layer is hidden. Show it to transform it.');
    return null;
  }
  if (!isRaster(layer)) {
    notify(api, 'Pick a pixel layer to transform.');
    return null;
  }
  if (layer.locks.position || layer.locks.pixels) {
    notify(api, 'The layer is locked.');
    return null;
  }
  if (layer.kind !== 'pixel') {
    void offerRasterize(api, layer);
    return null;
  }
  return layer;
}

/**
 * Starts transforming the active layer, or the selected part of it. With
 * `keepOriginal` the selected pixels are copied rather than cut.
 */
export function beginTransform(
  api: ToolApi,
  label = 'Free Transform',
  options: { keepOriginal?: boolean } = {},
): TransformState | null {
  const state = api.store.getState();
  const current = transforming(state);
  if (current) return current;
  const layer = transformable(api);
  if (layer?.kind !== 'pixel') return null;
  const { doc } = state;
  let t: TransformState;
  if (doc.selection) {
    const lifted = liftSelection(doc, layer, options.keepOriginal === true);
    if (!lifted) {
      notify(api, 'The selected area is empty.');
      return null;
    }
    t = {
      kind: 'transform',
      before: doc,
      base: lifted.base,
      layerId: 'studio-floating',
      targetId: layer.id,
      source: lifted.source,
      sourceRect: lifted.rect,
      quad: rectToQuad(lifted.rect),
      floating: true,
      label,
      selection: doc.selection,
    };
  } else {
    const content = layerContent(layer);
    if (!content) {
      notify(api, 'The layer is empty.');
      return null;
    }
    t = {
      kind: 'transform',
      before: doc,
      base: doc,
      layerId: layer.id,
      targetId: layer.id,
      source: content.source,
      sourceRect: content.rect,
      quad: rectToQuad(content.rect),
      floating: false,
      label,
      selection: null,
    };
  }
  state.setInteraction(t);
  showTransform(api, t);
  return t;
}

function showTransform(api: ToolApi, t: TransformState): void {
  const big = t.source.width * t.source.height > FAST_PREVIEW;
  const placed = placePixels(t.source, t.sourceRect, t.quad, big ? 'nearest' : 'bilinear');
  api.store.getState().showPreview({
    override: { id: t.layerId, pixels: placed.pixels, x: placed.x, y: placed.y },
    doc: t.base === api.store.getState().doc ? null : t.base,
    rect: null,
  });
}

/** Coalesces preview work to one per frame. */
const pending = new WeakMap<ToolApi, number>();

/** Moves the box's corners, and shows the result. */
export function setQuad(api: ToolApi, quad: Quad): void {
  const state = api.store.getState();
  const t = transforming(state);
  if (!t) return;
  state.setInteraction({ ...t, quad });
  if (pending.has(api)) return;
  const run = () => {
    pending.delete(api);
    const latest = transforming(api.store.getState());
    if (latest) showTransform(api, latest);
  };
  if (typeof requestAnimationFrame === 'function') pending.set(api, requestAnimationFrame(run));
  else run();
}

const unchanged = (t: TransformState): boolean => {
  const shift = wholeTranslation(t.sourceRect, t.quad);
  return shift !== null && shift.x === 0 && shift.y === 0;
};

export function commitTransform(api: ToolApi): void {
  const state = api.store.getState();
  const t = transforming(state);
  if (!t) return;
  const frame = pending.get(api);
  if (frame !== undefined) {
    cancelAnimationFrame(frame);
    pending.delete(api);
  }
  if (unchanged(t)) {
    cancelTransform(api);
    return;
  }
  state.setInteraction(null);
  state.commit(t.label, finishTransform(t, 'bicubic'));
}

export function cancelTransform(api: ToolApi): void {
  const state = api.store.getState();
  if (!transforming(state)) return;
  state.setInteraction(null);
  state.clearPreview();
}

/**
 * Changes the box with `change` — starting a transform if none is going —
 * e.g. Flip Horizontal from the menu. Outside Free Transform the change is
 * applied at once as its own step.
 */
export function transformBy(api: ToolApi, label: string, change: (quad: Quad) => Quad): void {
  const already = transforming(api.store.getState());
  const t = already ?? beginTransform(api, label);
  if (!t) return;
  setQuad(api, change(t.quad));
  if (!already) commitTransform(api);
}

/* ------------------------------------------------------------ handles */

const toScreen = (state: Studio, p: Point): Point => ({
  x: p.x * state.view.zoom + state.view.x,
  y: p.y * state.view.zoom + state.view.y,
});

/** Handle positions in document coordinates, as HANDLE_COORDS orders them. */
function handlePoints(quad: Quad): Point[] {
  const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const [a, b, c, d] = quad;
  return [a, b, c, d, mid(a, b), mid(b, c), mid(c, d), mid(d, a)];
}

type Hit = { kind: 'handle'; index: number } | { kind: 'inside' } | { kind: 'outside' };

function hitTest(state: Studio, t: TransformState, p: ToolPointer): Hit {
  const handles = handlePoints(t.quad);
  let best = -1;
  let bestDistance = HIT;
  handles.forEach((h, index) => {
    const s = toScreen(state, h);
    const distance = Math.hypot(s.x - p.screen.x, s.y - p.screen.y);
    if (distance <= bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  if (best >= 0) return { kind: 'handle', index: best };
  return quadContains(t.quad, p.point) ? { kind: 'inside' } : { kind: 'outside' };
}

const RESIZE = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];

function resizeCursor(state: Studio, t: TransformState, index: number): string {
  const handle = handlePoints(t.quad)[index];
  if (!handle) return 'default';
  const s = toScreen(state, handle);
  const c = toScreen(state, quadCentre(t.quad));
  const angle = (Math.atan2(s.y - c.y, s.x - c.x) * 180) / Math.PI;
  const step = Math.round((((angle % 180) + 180) % 180) / 45) % 4;
  return RESIZE[step] ?? 'default';
}

const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="white" stroke-width="4"><path d="M5 15a8 8 0 1 0 2-9"/><path d="M4 3v5h5"/></g><g stroke="black" stroke-width="1.8"><path d="M5 15a8 8 0 1 0 2-9"/><path d="M4 3v5h5"/></g></svg>',
)}") 12 12, alias`;

const cursor: Tool['cursor'] = (state, p) => {
  const t = transforming(state);
  if (!t || !p) return 'default';
  const hit = hitTest(state, t, p);
  if (hit.kind === 'handle') return p.mod ? 'default' : resizeCursor(state, t, hit.index);
  return hit.kind === 'inside' ? 'move' : ROTATE_CURSOR;
};

/** Keeps a move to the horizontal or vertical, whichever is larger. */
export function constrain(dx: number, dy: number): Point {
  return Math.abs(dx) >= Math.abs(dy) ? { x: dx, y: 0 } : { x: 0, y: dy };
}

const angleTo = (c: Point, p: Point): number => (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI;

export const transformTool: Tool = {
  cursor,
  down: (api, start) => {
    const state = api.store.getState();
    const t = transforming(state);
    if (!t) return null;
    const hit = hitTest(state, t, start);
    if (hit.kind === 'inside' && start.detail >= 2) {
      commitTransform(api);
      return null;
    }
    const from = t.quad;
    const centre = quadCentre(from);
    const startAngle = angleTo(centre, start.point);
    const baseAngle = quadAngle(from);
    const update = (p: ToolPointer): void => {
      const dx = p.point.x - start.point.x;
      const dy = p.point.y - start.point.y;
      if (hit.kind === 'inside') {
        const d = p.shift ? constrain(dx, dy) : { x: dx, y: dy };
        // Whole pixels, so a plain move doesn't resample.
        setQuad(api, translateQuad(from, Math.round(d.x), Math.round(d.y)));
        return;
      }
      if (hit.kind === 'outside') {
        let delta = angleTo(centre, p.point) - startAngle;
        if (p.shift) delta = Math.round((baseAngle + delta) / 15) * 15 - baseAngle;
        setQuad(api, rotateQuad(from, delta, centre));
        const shown = ((((baseAngle + delta) % 360) + 540) % 360) - 180;
        notify(api, `Angle: ${shown.toFixed(1)}°`);
        return;
      }
      // The handle follows the pointer from where it was, not from the pointer.
      const handle = handlePoints(from)[hit.index] ?? p.point;
      const to = { x: handle.x + dx, y: handle.y + dy };
      const corner = hit.index < 4;
      if (p.mod && corner && p.alt && p.shift) setQuad(api, perspectiveQuad(from, hit.index, to));
      else if (p.mod && corner) setQuad(api, distortQuad(from, hit.index, to));
      else if (p.mod) setQuad(api, skewQuad(from, hit.index, { x: dx, y: dy }));
      else {
        setQuad(api, scaleQuad(from, hit.index, to, { proportional: p.shift, fromCentre: p.alt }));
      }
    };
    return {
      move: update,
      cancel: () => setQuad(api, from),
    };
  },
  commit: commitTransform,
  cancel: cancelTransform,
  key: (api, event) => {
    const t = transforming(api.store.getState());
    if (!t) return false;
    const step = event.shiftKey ? 10 : 1;
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const move = moves[event.key];
    if (!move) return false;
    setQuad(api, translateQuad(t.quad, move.x, move.y));
    return true;
  },
  // Picking another tool applies the transform, as Photoshop offers to.
  deactivate: commitTransform,
};
