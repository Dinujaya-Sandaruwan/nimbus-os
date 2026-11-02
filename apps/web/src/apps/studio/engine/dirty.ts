/**
 * Works out which part of the image looks different between two document
 * states, so the view only repaints that. Documents are immutable, so
 * unchanged layers are the same objects and cost nothing to compare.
 */
import type { Doc, Layer } from './document';
import { effectsMargin, hasEffects } from './effects';
import { knownChange } from './pixel-patch';
import { intersectRect, unionRect, type Rect } from './pixels';

const EVERYTHING = Symbol('everything');
type Change = Rect | null | typeof EVERYTHING;

function merge(a: Change, b: Change): Change {
  if (a === EVERYTHING || b === EVERYTHING) return EVERYTHING;
  return unionRect(a, b);
}

/** The area a raster layer can paint, style included. */
function footprint(layer: Layer): Change {
  if (layer.kind === 'adjustment' || layer.kind === 'fill') return EVERYTHING;
  if (layer.kind === 'group') {
    const margin = styleReach(layer);
    let rect: Change = null;
    for (const child of layer.children) rect = merge(rect, footprint(child));
    if (!rect || rect === EVERYTHING || !margin) return rect;
    return grow(rect, margin);
  }
  if (!layer.visible) return null;
  const rect = { x: layer.x, y: layer.y, width: layer.pixels.width, height: layer.pixels.height };
  return grow(rect, styleReach(layer));
}

/** How far a layer's style paints past its pixels. */
const styleReach = (layer: Layer): number =>
  hasEffects(layer.effects) ? effectsMargin(layer.effects) : 0;

function grow(rect: Rect, margin: number): Rect {
  if (!margin) return rect;
  const m = Math.ceil(margin);
  return { x: rect.x - m, y: rect.y - m, width: rect.width + m * 2, height: rect.height + m * 2 };
}

function diffLists(a: Layer[], b: Layer[]): Change {
  if (a === b) return null;
  let change: Change = null;
  const before = new Map(a.map((layer) => [layer.id, layer]));
  const after = new Map(b.map((layer) => [layer.id, layer]));
  // Layers that came, went or changed order repaint where they are.
  const order = (list: Layer[], other: Map<string, Layer>) =>
    list.filter((layer) => other.has(layer.id)).map((layer) => layer.id);
  const sameOrder = order(a, after).join() === order(b, before).join();
  for (const layer of a) {
    const next = after.get(layer.id);
    if (!next) change = merge(change, layer.visible ? footprint(layer) : null);
    else if (!sameOrder && next.visible) change = merge(change, footprint(next));
  }
  for (const layer of b) {
    const prev = before.get(layer.id);
    if (!prev) change = merge(change, layer.visible ? footprint(layer) : null);
    else if (prev !== layer) change = merge(change, diffLayer(prev, layer));
    if (change === EVERYTHING) return change;
  }
  return change;
}

function diffLayer(a: Layer, b: Layer): Change {
  if (a === b) return null;
  if (!a.visible && !b.visible) return null;
  if (a.kind === 'group' && b.kind === 'group') {
    const own = { ...a, children: b.children, expanded: b.expanded };
    // Only the children changed: repaint where they did.
    if (shallowEqual(own, b)) return diffLists(a.children, b.children);
    return merge(footprint(a), footprint(b));
  }
  if (a.kind !== b.kind) return merge(footprint(a), footprint(b));
  // Only bookkeeping that doesn't show (name, locks, a folded group).
  if (shallowEqual({ ...a, name: b.name, locks: b.locks }, b)) return null;
  // Only part of its pixels changed, as history already worked out.
  if (a.kind === 'pixel' && b.kind === 'pixel' && a.pixels !== b.pixels && b.visible) {
    const rect = knownChange(a.pixels, b.pixels);
    if (rect && shallowEqual({ ...a, pixels: b.pixels, name: b.name, locks: b.locks }, b)) {
      return grow({ ...rect, x: rect.x + b.x, y: rect.y + b.y }, styleReach(b));
    }
  }
  return merge(a.visible ? footprint(a) : null, b.visible ? footprint(b) : null);
}

function shallowEqual(a: object, b: object): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every(
    (key) => (a as Record<string, unknown>)[key] === (b as Record<string, unknown>)[key],
  );
}

/** The region of the canvas that looks different, or null if none does. */
export function changedRect(a: Doc, b: Doc): Rect | null {
  const full = { x: 0, y: 0, width: b.width, height: b.height };
  if (a.width !== b.width || a.height !== b.height) return full;
  const change = diffLists(a.layers, b.layers);
  if (change === EVERYTHING) return full;
  return change ? intersectRect(change, b.width, b.height) : null;
}
