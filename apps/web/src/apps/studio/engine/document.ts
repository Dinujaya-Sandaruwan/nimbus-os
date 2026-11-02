/**
 * The document: a size, a tree of layers and a selection. Documents are
 * immutable — every edit makes a new Doc that shares whatever didn't
 * change, which is what lets history keep dozens of states cheaply.
 *
 * Layer lists run bottom to top, the order they are composited in.
 */
import type { Adjustment } from './adjustments';
import type { BlendMode } from './blend';
import type { RGB } from './color';
import type { LayerEffects } from './effects';
import type { GradientShape, GradientStop } from './gradient';
import type { Mask } from './mask';
import { createPixels, cropPixels, fillPixels, type Pixels, type Rect } from './pixels';

export interface LayerLocks {
  /** No painting. */
  pixels: boolean;
  /** No moving. */
  position: boolean;
  /** Painting keeps the existing alpha. */
  transparency: boolean;
}

export interface LayerMask {
  mask: Mask;
  /** Where the mask sits in the document. */
  x: number;
  y: number;
  /** The mask's value beyond its edges: 255 reveals, 0 hides. */
  outside: number;
  enabled: boolean;
  /** Moves with the layer. */
  linked: boolean;
  /** 0–1: how strongly the mask hides. */
  density: number;
  /** Blur radius applied when compositing. */
  feather: number;
}

export interface LayerBase {
  id: string;
  name: string;
  visible: boolean;
  /** 0–1, scales the layer and its effects. */
  opacity: number;
  /** 0–1, scales the layer's own pixels but not its effects. */
  fillOpacity: number;
  blendMode: BlendMode;
  /** Clipped to the layer below it. */
  clipped: boolean;
  locks: LayerLocks;
  mask: LayerMask | null;
  effects: LayerEffects;
}

interface RasterBase extends LayerBase {
  pixels: Pixels;
  /** Where the pixels sit in the document; they may reach past its edges. */
  x: number;
  y: number;
}

export interface PixelLayer extends RasterBase {
  kind: 'pixel';
}

export interface TextSpec {
  text: string;
  font: string;
  /** Points, at the document's resolution. */
  size: number;
  weight: number;
  italic: boolean;
  underline: boolean;
  color: RGB;
  align: 'left' | 'center' | 'right';
  /** Multiple of the size. */
  lineHeight: number;
  /** Thousandths of an em. */
  tracking: number;
  /** Anchor: the top-left of the text box, or its top-centre / top-right. */
  x: number;
  y: number;
  /** Wraps within this width; null for point text. */
  boxWidth: number | null;
  antialias: boolean;
}

/** Text is drawn by the app (it needs canvas) into `pixels`. */
export interface TextLayer extends RasterBase {
  kind: 'text';
  text: TextSpec;
}

export type ShapeType = 'rectangle' | 'ellipse' | 'polygon' | 'star' | 'line';

export interface ShapeSpec {
  type: ShapeType;
  /** The box the shape fills, in document coordinates. */
  box: Rect;
  /** Rounded corners for rectangles. */
  radius: number;
  /** Polygons and stars. */
  sides: number;
  /** Stars: inner radius as a fraction of the outer. */
  inset: number;
  /** Degrees. */
  rotation: number;
  fill: RGB | null;
  stroke: RGB | null;
  strokeWidth: number;
}

export interface ShapeLayer extends RasterBase {
  kind: 'shape';
  shape: ShapeSpec;
}

export interface AdjustmentLayer extends LayerBase {
  kind: 'adjustment';
  adjustment: Adjustment;
}

export type Fill =
  | { type: 'color'; color: RGB }
  | {
      type: 'gradient';
      stops: GradientStop[];
      shape: GradientShape;
      angle: number;
      /** 0.1–10: how much of the document the gradient spans. */
      scale: number;
      reverse: boolean;
    };

export interface FillLayer extends LayerBase {
  kind: 'fill';
  fill: Fill;
}

export interface GroupLayer extends LayerBase {
  kind: 'group';
  /** Bottom first. */
  children: Layer[];
  /** Children blend straight into what is below, instead of into the group first. */
  passThrough: boolean;
  expanded: boolean;
}

export type RasterLayer = PixelLayer | TextLayer | ShapeLayer;
export type Layer = RasterLayer | AdjustmentLayer | FillLayer | GroupLayer;
export type LayerKind = Layer['kind'];

export interface Guide {
  id: string;
  orientation: 'horizontal' | 'vertical';
  position: number;
}

export interface Doc {
  width: number;
  height: number;
  /** Pixels per inch. */
  resolution: number;
  /** Bottom first. */
  layers: Layer[];
  activeId: string | null;
  /** Document-sized; null when nothing is selected. */
  selection: Mask | null;
  guides: Guide[];
}

let counter = 0;
const session = Math.floor(Math.random() * 0x10000).toString(36);

export function newId(): string {
  counter += 1;
  return `${session}-${counter.toString(36)}`;
}

const NO_LOCKS: LayerLocks = { pixels: false, position: false, transparency: false };

function base(name: string): LayerBase {
  return {
    id: newId(),
    name,
    visible: true,
    opacity: 1,
    fillOpacity: 1,
    blendMode: 'normal',
    clipped: false,
    locks: NO_LOCKS,
    mask: null,
    effects: {},
  };
}

export function createPixelLayer(name: string, pixels: Pixels, x = 0, y = 0): PixelLayer {
  return { ...base(name), kind: 'pixel', pixels, x, y };
}

export function createTextLayer(text: TextSpec, pixels: Pixels, x: number, y: number): TextLayer {
  const first = text.text.split('\n')[0]?.trim().slice(0, 40) ?? '';
  const name = first === '' ? 'Text' : first;
  return { ...base(name), kind: 'text', text, pixels, x, y };
}

const SHAPE_NAMES: Record<ShapeType, string> = {
  rectangle: 'Rectangle',
  ellipse: 'Ellipse',
  polygon: 'Polygon',
  star: 'Star',
  line: 'Line',
};

export function createShapeLayer(
  shape: ShapeSpec,
  pixels: Pixels,
  x: number,
  y: number,
): ShapeLayer {
  return { ...base(SHAPE_NAMES[shape.type]), kind: 'shape', shape, pixels, x, y };
}

export function createAdjustmentLayer(adjustment: Adjustment, name: string): AdjustmentLayer {
  return { ...base(name), kind: 'adjustment', adjustment };
}

export function createFillLayer(fill: Fill): FillLayer {
  const name = fill.type === 'color' ? 'Color Fill' : 'Gradient Fill';
  return { ...base(name), kind: 'fill', fill };
}

export function createGroup(name: string, children: Layer[] = []): GroupLayer {
  return { ...base(name), kind: 'group', children, passThrough: true, expanded: true };
}

export function createDocument(
  width: number,
  height: number,
  options: { background?: RGB | null; resolution?: number } = {},
): Doc {
  const { background = { r: 255, g: 255, b: 255 }, resolution = 72 } = options;
  const pixels = createPixels(width, height);
  if (background) fillPixels(pixels, background.r, background.g, background.b);
  const layer = createPixelLayer(background ? 'Background' : 'Layer 1', pixels);
  return {
    width,
    height,
    resolution,
    layers: [layer],
    activeId: layer.id,
    selection: null,
    guides: [],
  };
}

/** Makes a new copy with fresh ids all the way down. */
export function duplicateLayer(layer: Layer, name = `${layer.name} copy`): Layer {
  const copy = { ...layer, id: newId(), name };
  if (copy.kind === 'group') {
    copy.children = copy.children.map((child) => duplicateLayer(child, child.name));
  }
  return copy;
}

export function isRaster(layer: Layer): layer is RasterLayer {
  return layer.kind === 'pixel' || layer.kind === 'text' || layer.kind === 'shape';
}

/** Every layer in the tree, depth first, each group before its children. */
export function allLayers(layers: Layer[]): Layer[] {
  return layers.flatMap((layer) =>
    layer.kind === 'group' ? [layer, ...allLayers(layer.children)] : [layer],
  );
}

export function findLayer(layers: Layer[], id: string | null): Layer | null {
  if (id === null) return null;
  for (const layer of layers) {
    if (layer.id === id) return layer;
    if (layer.kind === 'group') {
      const found = findLayer(layer.children, id);
      if (found) return found;
    }
  }
  return null;
}

export interface LayerPlace {
  /** The group holding the layer; null at the top level. */
  parent: GroupLayer | null;
  siblings: Layer[];
  index: number;
}

export function findPlace(
  layers: Layer[],
  id: string,
  parent: GroupLayer | null = null,
): LayerPlace | null {
  const index = layers.findIndex((layer) => layer.id === id);
  if (index >= 0) return { parent, siblings: layers, index };
  for (const layer of layers) {
    if (layer.kind === 'group') {
      const found = findPlace(layer.children, id, layer);
      if (found) return found;
    }
  }
  return null;
}

/** The groups holding a layer, outermost first. */
export function ancestors(layers: Layer[], id: string): GroupLayer[] {
  const path: GroupLayer[] = [];
  let place = findPlace(layers, id);
  while (place?.parent) {
    path.unshift(place.parent);
    place = findPlace(layers, place.parent.id);
  }
  return path;
}

/** Whether a layer shows: it and every group around it is visible. */
export function isShown(layers: Layer[], id: string): boolean {
  const layer = findLayer(layers, id);
  return Boolean(layer?.visible) && ancestors(layers, id).every((group) => group.visible);
}

/** Replaces one layer, copying only the path down to it. */
export function updateLayer(layers: Layer[], id: string, update: (layer: Layer) => Layer): Layer[] {
  for (const [index, layer] of layers.entries()) {
    let replaced: Layer | null = null;
    if (layer.id === id) replaced = update(layer);
    else if (layer.kind === 'group') {
      const children = updateLayer(layer.children, id, update);
      if (children !== layer.children) replaced = { ...layer, children };
    }
    if (replaced) return layers.with(index, replaced);
  }
  return layers;
}

export function removeLayer(layers: Layer[], id: string): Layer[] {
  const next: Layer[] = [];
  let changed = false;
  for (const layer of layers) {
    if (layer.id === id) {
      changed = true;
      continue;
    }
    if (layer.kind === 'group') {
      const children = removeLayer(layer.children, id);
      if (children !== layer.children) {
        changed = true;
        next.push({ ...layer, children });
        continue;
      }
    }
    next.push(layer);
  }
  return changed ? next : layers;
}

/**
 * Puts a layer into a group (or the top level when `parentId` is null)
 * at an index counted from the bottom.
 */
export function insertLayer(
  layers: Layer[],
  layer: Layer,
  parentId: string | null,
  index: number,
): Layer[] {
  const insert = (list: Layer[]): Layer[] => {
    const at = Math.max(0, Math.min(list.length, index));
    return [...list.slice(0, at), layer, ...list.slice(at)];
  };
  if (parentId === null) return insert(layers);
  return updateLayer(layers, parentId, (group) =>
    group.kind === 'group' ? { ...group, children: insert(group.children) } : group,
  );
}

/** Puts a new layer just above another, in the same group. */
export function insertAbove(layers: Layer[], layer: Layer, id: string | null): Layer[] {
  const place = id === null ? null : findPlace(layers, id);
  if (!place) return [...layers, layer];
  return insertLayer(layers, layer, place.parent?.id ?? null, place.index + 1);
}

/** Moves a layer to another place; refuses to put a group inside itself. */
export function moveLayer(
  layers: Layer[],
  id: string,
  parentId: string | null,
  index: number,
): Layer[] {
  const layer = findLayer(layers, id);
  if (!layer) return layers;
  if (parentId !== null && (parentId === id || findLayer([layer], parentId))) return layers;
  const place = findPlace(layers, id);
  // Removing the layer first shifts later siblings down by one.
  const sameParent = (place?.parent?.id ?? null) === parentId;
  const target = sameParent && place && place.index < index ? index - 1 : index;
  return insertLayer(removeLayer(layers, id), layer, parentId, target);
}

/** Moves a layer one step up or down among its siblings. */
export function shiftLayer(layers: Layer[], id: string, step: 1 | -1): Layer[] {
  const place = findPlace(layers, id);
  if (!place) return layers;
  const target = place.index + step;
  if (target < 0 || target >= place.siblings.length) return layers;
  return moveLayer(layers, id, place.parent?.id ?? null, step > 0 ? target + 1 : target);
}

/**
 * The layer a clipped layer is clipped to: the nearest unclipped sibling
 * below it. Null when the layer isn't clipped or nothing is below.
 */
export function clippingBase(siblings: Layer[], index: number): Layer | null {
  if (!siblings[index]?.clipped) return null;
  for (let i = index - 1; i >= 0; i--) {
    const layer = siblings[i];
    if (layer && !layer.clipped) return layer;
  }
  return null;
}

/** "Layer 4", one more than the highest number used so far. */
export function nextLayerName(layers: Layer[], prefix = 'Layer'): string {
  let highest = 0;
  const pattern = new RegExp(`^${prefix} (\\d+)$`);
  for (const layer of allLayers(layers)) {
    const match = pattern.exec(layer.name);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `${prefix} ${highest + 1}`;
}

export function layerRect(layer: RasterLayer): Rect {
  return { x: layer.x, y: layer.y, width: layer.pixels.width, height: layer.pixels.height };
}

/**
 * Grows a raster layer's pixels so they cover `rect` (document
 * coordinates), so painting can reach beyond where the layer had content.
 */
export function ensureCovers<T extends RasterLayer>(layer: T, rect: Rect): T {
  const x0 = Math.min(layer.x, rect.x);
  const y0 = Math.min(layer.y, rect.y);
  const x1 = Math.max(layer.x + layer.pixels.width, rect.x + rect.width);
  const y1 = Math.max(layer.y + layer.pixels.height, rect.y + rect.height);
  if (
    x0 === layer.x &&
    y0 === layer.y &&
    x1 - x0 === layer.pixels.width &&
    y1 - y0 === layer.pixels.height
  ) {
    return layer;
  }
  const pixels = cropPixels(layer.pixels, {
    x: x0 - layer.x,
    y: y0 - layer.y,
    width: x1 - x0,
    height: y1 - y0,
  });
  return { ...layer, pixels, x: x0, y: y0 };
}

/** The part of a pixel buffer that isn't transparent, or null if none is. */
export function opaqueBounds(pixels: Pixels): Rect | null {
  const { width, height, data } = pixels;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** Shrinks a raster layer to its content, so empty margins don't cost memory. */
export function trimLayer<T extends RasterLayer>(layer: T): T {
  const bounds = opaqueBounds(layer.pixels) ?? { x: 0, y: 0, width: 1, height: 1 };
  if (bounds.width === layer.pixels.width && bounds.height === layer.pixels.height) return layer;
  return {
    ...layer,
    pixels: cropPixels(layer.pixels, bounds),
    x: layer.x + bounds.x,
    y: layer.y + bounds.y,
  };
}

/**
 * The same document with its own wrappers around every buffer. History can
 * hollow the wrappers of a state it has moved past, so something that reads
 * a document across an await has to hold on to the arrays through these.
 */
export function detachBuffers(doc: Doc): Doc {
  const detach = (layer: Layer): Layer => {
    const mask = layer.mask ? { ...layer.mask, mask: { ...layer.mask.mask } } : layer.mask;
    if (isRaster(layer)) return { ...layer, mask, pixels: { ...layer.pixels } };
    if (layer.kind === 'group') {
      return { ...layer, mask, children: layer.children.map(detach) };
    }
    return { ...layer, mask };
  };
  return { ...doc, layers: doc.layers.map(detach) };
}

/** Distinct pixel and mask buffers in the document, to budget history by. */
export function docBuffers(doc: Doc): Set<ArrayBuffer> {
  const buffers = new Set<ArrayBuffer>();
  for (const layer of allLayers(doc.layers)) {
    if (isRaster(layer)) buffers.add(layer.pixels.data.buffer);
    if (layer.mask) buffers.add(layer.mask.mask.data.buffer as ArrayBuffer);
  }
  if (doc.selection) buffers.add(doc.selection.data.buffer as ArrayBuffer);
  return buffers;
}
