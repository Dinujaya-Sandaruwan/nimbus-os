/**
 * The Move tool: drags the active layer, or the selected pixels on it (Alt
 * drags a copy). Ctrl-click, or Auto-Select, picks the layer under the
 * pointer; with Show Transform Controls the handles start Free Transform.
 */
import { isRaster, opaqueBounds, updateLayer, type Doc, type Layer } from '../engine/document';
import type { Point } from '../engine/pixels';
import { rectToQuad, translateQuad } from '../engine/quad';
import { activeLayer, type Studio } from '../state/store';
import { dragGuide, guideAt } from './guides';
import { beginTransform, commitTransform, constrain, setQuad, transformTool } from './transform';
import { notify, type Tool, type ToolApi, type ToolPointer } from './types';

/** A layer moved by whole pixels; groups move everything in them. */
export function offsetLayer(layer: Layer, dx: number, dy: number): Layer {
  const mask = layer.mask?.linked
    ? { ...layer.mask, x: layer.mask.x + dx, y: layer.mask.y + dy }
    : layer.mask;
  if (layer.kind === 'group') {
    return { ...layer, mask, children: layer.children.map((c) => offsetLayer(c, dx, dy)) };
  }
  if (isRaster(layer)) return { ...layer, mask, x: layer.x + dx, y: layer.y + dy };
  return { ...layer, mask };
}

function moveInDoc(doc: Doc, id: string, dx: number, dy: number): Doc {
  return { ...doc, layers: updateLayer(doc.layers, id, (l) => offsetLayer(l, dx, dy)) };
}

/** Whether a layer shows a pixel at a document point. */
function hits(layer: Layer, x: number, y: number): boolean {
  if (!layer.visible || !isRaster(layer)) return false;
  const lx = x - layer.x;
  const ly = y - layer.y;
  if (lx < 0 || ly < 0 || lx >= layer.pixels.width || ly >= layer.pixels.height) return false;
  return (layer.pixels.data[(ly * layer.pixels.width + lx) * 4 + 3] ?? 0) > 12;
}

/** The topmost visible layer with a pixel at the point. */
export function layerAt(layers: Layer[], point: Point): Layer | null {
  const x = Math.floor(point.x);
  const y = Math.floor(point.y);
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer?.visible) continue;
    if (layer.kind === 'group') {
      const inside = layerAt(layer.children, point);
      if (inside) return inside;
    } else if (hits(layer, x, y)) {
      return layer;
    }
  }
  return null;
}

/** Makes a layer the active one without adding a history step. */
function activate(api: ToolApi, id: string): void {
  const state = api.store.getState();
  if (state.doc.activeId !== id) state.update({ ...state.doc, activeId: id });
}

/** Content bounds are costly, so they're remembered per pixel buffer. */
const boundsCache = new WeakMap<object, ReturnType<typeof opaqueBounds>>();

/** The box Show Transform Controls draws around the active layer. */
export function layerBox(state: Pick<Studio, 'doc'>): ReturnType<typeof rectToQuad> | null {
  const layer = activeLayer(state);
  if (!layer || !isRaster(layer)) return null;
  let bounds = boundsCache.get(layer.pixels);
  if (bounds === undefined) {
    bounds = opaqueBounds(layer.pixels);
    boundsCache.set(layer.pixels, bounds);
  }
  if (!bounds) return null;
  return rectToQuad({ ...bounds, x: bounds.x + layer.x, y: bounds.y + layer.y });
}

function nearHandle(state: Studio, p: ToolPointer): boolean {
  const box = layerBox(state);
  if (!box) return false;
  const [a, b, c, d] = box;
  const mid = (u: Point, v: Point): Point => ({ x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 });
  return [a, b, c, d, mid(a, b), mid(b, c), mid(c, d), mid(d, a)].some((h) => {
    const x = h.x * state.view.zoom + state.view.x;
    const y = h.y * state.view.zoom + state.view.y;
    return Math.hypot(x - p.screen.x, y - p.screen.y) <= 7;
  });
}

/** Drags the selected pixels as a floating transform, applied on release. */
function dragSelection(api: ToolApi, start: ToolPointer) {
  const t = beginTransform(api, start.alt ? 'Duplicate' : 'Move', { keepOriginal: start.alt });
  if (!t) return null;
  const from = t.quad;
  return {
    move: (p: ToolPointer) => {
      const dx = p.point.x - start.point.x;
      const dy = p.point.y - start.point.y;
      const d = p.shift ? constrain(dx, dy) : { x: dx, y: dy };
      setQuad(api, translateQuad(from, Math.round(d.x), Math.round(d.y)));
    },
    up: () => commitTransform(api),
    cancel: () => {
      setQuad(api, from);
      commitTransform(api);
    },
  };
}

/** Drags a whole layer (or group) by whole pixels. */
function dragLayer(api: ToolApi, start: ToolPointer, layer: Layer) {
  const { store } = api;
  const doc = store.getState().doc;
  let offset = { x: 0, y: 0 };
  return {
    move: (p: ToolPointer) => {
      const dx = p.point.x - start.point.x;
      const dy = p.point.y - start.point.y;
      const d = p.shift ? constrain(dx, dy) : { x: dx, y: dy };
      offset = { x: Math.round(d.x), y: Math.round(d.y) };
      store.getState().showPreview({
        override: null,
        doc: moveInDoc(doc, layer.id, offset.x, offset.y),
        rect: null,
      });
    },
    up: () => {
      const state = store.getState();
      if (offset.x === 0 && offset.y === 0) {
        state.clearPreview();
        return;
      }
      state.commit('Move', moveInDoc(state.doc, layer.id, offset.x, offset.y));
    },
    cancel: () => store.getState().clearPreview(),
  };
}

function movable(api: ToolApi, layer: Layer | null): layer is Layer {
  if (!layer) {
    notify(api, 'Select a layer to move.');
    return false;
  }
  if (layer.locks.position) {
    notify(api, 'The layer’s position is locked.');
    return false;
  }
  return true;
}

/** Arrow keys nudge the layer or the selected pixels; Shift by 10. */
function nudge(api: ToolApi, event: KeyboardEvent): boolean {
  const step = event.shiftKey ? 10 : 1;
  const moves: Record<string, Point> = {
    ArrowLeft: { x: -step, y: 0 },
    ArrowRight: { x: step, y: 0 },
    ArrowUp: { x: 0, y: -step },
    ArrowDown: { x: 0, y: step },
  };
  const move = moves[event.key];
  if (!move || event.ctrlKey || event.metaKey) return false;
  const state = api.store.getState();
  const layer = activeLayer(state);
  if (!movable(api, layer)) return true;
  if (state.doc.selection && layer.kind === 'pixel') {
    const t = beginTransform(api, 'Nudge');
    if (t) {
      setQuad(api, translateQuad(t.quad, move.x, move.y));
      commitTransform(api);
    }
    return true;
  }
  const last = state.history.entries[state.history.index];
  state.commit('Nudge', moveInDoc(state.doc, layer.id, move.x, move.y), {
    amend: last?.label === 'Nudge',
  });
  return true;
}

export const moveTool: Tool = {
  cursor: (state, p) => {
    const guide = p && guideAt(state, p.screen);
    if (guide) return guide.orientation === 'vertical' ? 'col-resize' : 'row-resize';
    if (p && state.settings.move.showTransform && nearHandle(state, p)) return 'nwse-resize';
    return 'move';
  },
  down: (api, start) => {
    const state = api.store.getState();
    const guide = guideAt(state, start.screen);
    if (guide) {
      const drag = dragGuide(api.store, guide.orientation, guide);
      return {
        move: (p) => drag.move(p.point),
        up: (p) => drag.up(p.point),
        cancel: drag.cancel,
      };
    }
    if (state.settings.move.autoSelect !== start.mod) {
      const picked = layerAt(state.doc.layers, start.point);
      if (picked) activate(api, picked.id);
    }
    const fresh = api.store.getState();
    if (fresh.settings.move.showTransform && nearHandle(fresh, start) && beginTransform(api)) {
      return transformTool.down(api, start);
    }
    const layer = activeLayer(fresh);
    if (!movable(api, layer)) return null;
    if (fresh.doc.selection && layer.kind === 'pixel') return dragSelection(api, start);
    return dragLayer(api, start, layer);
  },
  key: nudge,
};
