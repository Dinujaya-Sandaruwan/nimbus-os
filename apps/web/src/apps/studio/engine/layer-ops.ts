/**
 * Operations that combine or convert layers: rasterising, merging,
 * flattening, stamping, and lifting the selection onto a new layer.
 */
import type { RGB } from './color';
import { renderDocument, renderLayer } from './composite';
import {
  allLayers,
  createPixelLayer,
  findLayer,
  findPlace,
  insertLayer,
  isRaster,
  layerRect,
  nextLayerName,
  opaqueBounds,
  removeLayer,
  trimLayer,
  updateLayer,
  type Doc,
  type Layer,
  type PixelLayer,
} from './document';
import { createPixels, fillPixels, unionRect, type Pixels, type Rect } from './pixels';

/** The document area plus anything raster layers hang past it. */
function extent(doc: Doc, layers: Layer[]): Rect {
  let rect: Rect = { x: 0, y: 0, width: doc.width, height: doc.height };
  for (const layer of allLayers(layers)) {
    if (isRaster(layer)) {
      rect = unionRect(rect, layerRect(layer)) ?? rect;
    }
  }
  return rect;
}

/** A layer's look with its own opacity and blend mode left out. */
function contentOnly(layer: Layer): Layer {
  return { ...layer, opacity: 1, blendMode: 'normal', visible: true };
}

/** Pixels that stand in for `layers` stacked on their own. */
function flatten(doc: Doc, layers: Layer[]): { pixels: Pixels; x: number; y: number } {
  const rect = extent(doc, layers);
  return { pixels: renderDocument({ ...doc, layers }, { rect }), x: rect.x, y: rect.y };
}

function asPixelLayer(from: Layer, content: { pixels: Pixels; x: number; y: number }): PixelLayer {
  const layer: PixelLayer = {
    ...createPixelLayer(from.name, content.pixels, content.x, content.y),
    id: from.id,
    visible: from.visible,
    opacity: from.opacity,
    blendMode: from.blendMode,
    clipped: from.clipped,
    locks: from.locks,
  };
  return trimLayer(layer);
}

function replace(doc: Doc, id: string, layer: Layer): Doc {
  return { ...doc, layers: updateLayer(doc.layers, id, () => layer) };
}

/** Whether a layer is live (text, shape, fill, group) and can become pixels. */
export function canRasterize(layer: Layer): boolean {
  return layer.kind === 'text' || layer.kind === 'shape' || layer.kind === 'fill';
}

/**
 * Turns a text, shape or fill layer into plain pixels, keeping its mask,
 * style, opacity and blend mode.
 */
export function rasterizeLayer(doc: Doc, id: string): Doc {
  const layer = findLayer(doc.layers, id);
  if (!layer || !canRasterize(layer)) return doc;
  if (layer.kind === 'text' || layer.kind === 'shape') {
    const { pixels, x, y } = layer;
    const pixelLayer: PixelLayer = {
      ...createPixelLayer(layer.name, pixels, x, y),
      ...baseOf(layer),
    };
    return replace(doc, id, pixelLayer);
  }
  // A fill only exists where it's drawn: the canvas.
  const bare: Layer = { ...contentOnly(layer), mask: null, effects: {}, fillOpacity: 1 };
  const pixels = renderLayer(doc, bare);
  const pixelLayer: PixelLayer = { ...createPixelLayer(layer.name, pixels), ...baseOf(layer) };
  return replace(doc, id, pixelLayer);
}

function baseOf(layer: Layer): Omit<PixelLayer, 'kind' | 'pixels' | 'x' | 'y'> {
  const { id, name, visible, opacity, fillOpacity, blendMode, clipped, locks, mask, effects } =
    layer;
  return { id, name, visible, opacity, fillOpacity, blendMode, clipped, locks, mask, effects };
}

/** Bakes a layer's style and mask into its pixels. */
export function rasterizeStyle(doc: Doc, id: string): Doc {
  const layer = findLayer(doc.layers, id);
  if (!layer || layer.kind === 'adjustment' || layer.kind === 'group') return doc;
  const baked: Layer = { ...contentOnly(layer), clipped: false };
  const pixelLayer = asPixelLayer(layer, flatten(doc, [baked]));
  return replace(doc, id, { ...pixelLayer, fillOpacity: 1, mask: null, effects: {} });
}

/** The layer Merge Down would merge into, or null when it can't. */
export function mergeTarget(doc: Doc, id: string): Layer | null {
  const place = findPlace(doc.layers, id);
  if (!place) return null;
  const below = place.siblings[place.index - 1];
  if (!below || below.kind === 'adjustment' || below.kind === 'group') return null;
  if (!below.visible) return null;
  return below;
}

/**
 * Merges a layer into the one below it. The result keeps the lower layer's
 * name, opacity and blend mode; the upper layer's are applied to it.
 */
export function mergeDown(doc: Doc, id: string): Doc {
  const place = findPlace(doc.layers, id);
  const below = mergeTarget(doc, id);
  const layer = place?.siblings[place.index];
  if (!place || !below || !layer) return doc;
  const merged = asPixelLayer(
    below,
    flatten(doc, [{ ...contentOnly(below), clipped: false }, layer]),
  );
  const layers = removeLayer(
    updateLayer(doc.layers, below.id, () => merged),
    id,
  );
  return { ...doc, layers, activeId: below.id };
}

/** Flattens a group into one pixel layer, in the group's place. */
export function mergeGroup(doc: Doc, id: string): Doc {
  const group = findLayer(doc.layers, id);
  if (group?.kind !== 'group') return doc;
  // A pass-through group composites onto nothing here, which is the same as normal.
  const merged = asPixelLayer(group, flatten(doc, [{ ...contentOnly(group), clipped: false }]));
  return { ...replace(doc, id, merged), activeId: id };
}

/** Merges every visible layer into one, keeping hidden layers apart. */
export function mergeVisible(doc: Doc): Doc {
  const visible = doc.layers.filter((layer) => layer.visible);
  const first = visible[0];
  if (!first || visible.length < 2) return doc;
  const merged = asPixelLayer(first, flatten(doc, visible));
  const pixelLayer: PixelLayer = { ...merged, opacity: 1, blendMode: 'normal', clipped: false };
  const layers = doc.layers.flatMap((layer) => {
    if (layer === first) return [pixelLayer];
    return layer.visible ? [] : [layer];
  });
  return { ...doc, layers, activeId: pixelLayer.id };
}

/**
 * Flattens the image into a single background layer, discarding hidden
 * layers. Transparent areas are filled with `matte` unless it is null.
 */
export function flattenImage(doc: Doc, matte: RGB | null = { r: 255, g: 255, b: 255 }): Doc {
  const pixels = renderDocument(doc);
  let content = pixels;
  if (matte) {
    content = fillPixels(createPixels(doc.width, doc.height), matte.r, matte.g, matte.b);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const a = (pixels.data[i + 3] ?? 0) / 255;
      for (let c = 0; c < 3; c++) {
        const under = content.data[i + c] ?? 0;
        content.data[i + c] = (pixels.data[i + c] ?? 0) * a + under * (1 - a);
      }
    }
  }
  const background = createPixelLayer('Background', content);
  return { ...doc, layers: [background], activeId: background.id };
}

/** Adds a new layer on top holding everything visible, merged. */
export function stampVisible(doc: Doc): Doc {
  const stamp = trimLayer(createPixelLayer(nextLayerName(doc.layers), renderDocument(doc)));
  return { ...doc, layers: [...doc.layers, stamp], activeId: stamp.id };
}

/**
 * Splits a pixel layer's pixels by the selection: what's inside, and
 * what's left when that is taken away.
 */
export function splitBySelection(
  layer: PixelLayer,
  selection: Doc['selection'],
): { inside: Pixels; outside: Pixels } {
  const { pixels } = layer;
  const inside = createPixels(pixels.width, pixels.height);
  const outside = createPixels(pixels.width, pixels.height);
  inside.data.set(pixels.data);
  outside.data.set(pixels.data);
  for (let y = 0; y < pixels.height; y++) {
    const dy = y + layer.y;
    for (let x = 0; x < pixels.width; x++) {
      const dx = x + layer.x;
      let k = 1;
      if (selection) {
        const covered = dx >= 0 && dy >= 0 && dx < selection.width && dy < selection.height;
        k = covered ? (selection.data[dy * selection.width + dx] ?? 0) / 255 : 0;
      }
      const i = (y * pixels.width + x) * 4 + 3;
      const alpha = pixels.data[i] ?? 0;
      inside.data[i] = alpha * k;
      outside.data[i] = alpha * (1 - k);
    }
  }
  return { inside, outside };
}

/**
 * Layer via Copy (cut = false) or via Cut: lifts the selected part of a
 * pixel layer onto a new layer just above it. Without a selection the
 * whole layer is lifted.
 */
export function layerVia(doc: Doc, id: string, cut: boolean): Doc {
  const layer = findLayer(doc.layers, id);
  const place = findPlace(doc.layers, id);
  if (layer?.kind !== 'pixel' || !place) return doc;
  const { inside, outside } = splitBySelection(layer, doc.selection);
  if (!opaqueBounds(inside)) return doc;
  const lifted = trimLayer(createPixelLayer(nextLayerName(doc.layers), inside, layer.x, layer.y));
  let layers = doc.layers;
  if (cut) layers = updateLayer(layers, id, () => ({ ...layer, pixels: outside }));
  layers = insertLayer(layers, lifted, place.parent?.id ?? null, place.index + 1);
  return { ...doc, layers, activeId: lifted.id, selection: null };
}
