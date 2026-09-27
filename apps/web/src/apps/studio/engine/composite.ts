/**
 * Renders a document's layer tree into pixels: masks, clipping groups,
 * adjustment and fill layers, isolated and pass-through groups, and layer
 * styles. Renders any part of the document, so the viewport only has to
 * recomposite what changed.
 */
import { applyAdjustment } from './adjustments';
import { blendInto, mixInto, type BlendMode, type BlendOptions } from './blend';
import type { AdjustmentLayer, Doc, FillLayer, GroupLayer, Layer, LayerMask } from './document';
import { effectsMargin, hasEffects, renderEffects, type StyledLayer } from './effects';
import { renderGradient } from './gradient';
import { createMask, type Mask } from './mask';
import { featherMask } from './mask-ops';
import { clonePixels, createPixels, fillPixels, type Pixels, type Rect } from './pixels';

/** A buffer and where its top-left sits in the document. */
interface Surface {
  pixels: Pixels;
  x: number;
  y: number;
}

export interface RenderOptions {
  /** The part of the document to render; the whole of it by default. */
  rect?: Rect;
  /** Pixels to show for a layer instead of its own, e.g. mid-stroke. */
  override?: { id: string; pixels: Pixels; x: number; y: number } | null;
  /** Layers to leave out, e.g. one being dragged as a floating preview. */
  hidden?: ReadonlySet<string>;
}

interface Context {
  doc: Doc;
  override: RenderOptions['override'];
  hidden: ReadonlySet<string> | undefined;
}

const derivedMasks = new WeakMap<LayerMask, { mask: Mask; outside: number }>();

/** A layer mask with its feather and density applied. */
export function effectiveMask(layerMask: LayerMask): { mask: Mask; outside: number } {
  const cached = derivedMasks.get(layerMask);
  if (cached) return cached;
  let mask =
    layerMask.feather > 0 ? featherMask(layerMask.mask, layerMask.feather) : layerMask.mask;
  const density = Math.max(0, Math.min(1, layerMask.density));
  const soften = (value: number): number => Math.round(255 - density * (255 - value));
  if (density < 1) {
    const softened = createMask(mask.width, mask.height);
    for (let i = 0; i < mask.data.length; i++) softened.data[i] = soften(mask.data[i] ?? 0);
    mask = softened;
  }
  const result = { mask, outside: soften(layerMask.outside) };
  derivedMasks.set(layerMask, result);
  return result;
}

function maskOption(layer: Layer, surface: Surface): BlendOptions['mask'] {
  const { mask } = layer;
  if (!mask?.enabled) return null;
  const derived = effectiveMask(mask);
  return { ...derived, x: mask.x - surface.x, y: mask.y - surface.y };
}

/** Pixel content of a layer that has some, in document coordinates. */
interface Content {
  pixels: Pixels;
  x: number;
  y: number;
  /** Stable while the content doesn't change, for caching effects. */
  key: object | null;
}

function fillContent(layer: FillLayer, area: Rect, doc: Doc): Content {
  const { fill } = layer;
  if (fill.type === 'color') {
    const pixels = fillPixels(
      createPixels(area.width, area.height),
      fill.color.r,
      fill.color.g,
      fill.color.b,
    );
    return { pixels, x: area.x, y: area.y, key: null };
  }
  const radians = (fill.angle * Math.PI) / 180;
  const reach =
    ((Math.abs(Math.cos(radians)) * doc.width + Math.abs(Math.sin(radians)) * doc.height) / 2) *
    fill.scale;
  const cx = doc.width / 2 - area.x;
  const cy = doc.height / 2 - area.y;
  const dx = Math.cos(radians) * reach;
  const dy = -Math.sin(radians) * reach;
  const radial = fill.shape !== 'linear' && fill.shape !== 'reflected';
  const pixels = renderGradient(area.width, area.height, {
    shape: fill.shape,
    start: radial ? { x: cx, y: cy } : { x: cx - dx, y: cy - dy },
    end: { x: cx + dx, y: cy + dy },
    stops: fill.stops,
    reverse: fill.reverse,
    dither: true,
  });
  return { pixels, x: area.x, y: area.y, key: null };
}

function containsId(layers: Layer[], id: string): boolean {
  return layers.some(
    (layer) => layer.id === id || (layer.kind === 'group' && containsId(layer.children, id)),
  );
}

const groupContents = new WeakMap<GroupLayer, Pixels>();

/** An isolated group's children, flattened over `area`. */
function groupContent(group: GroupLayer, area: Rect, ctx: Context, cache: boolean): Content {
  const cacheable =
    cache && !ctx.hidden?.size && !(ctx.override && containsId(group.children, ctx.override.id));
  const cached = cacheable ? groupContents.get(group) : undefined;
  if (cached) return { pixels: cached, x: area.x, y: area.y, key: cached };
  const surface: Surface = { pixels: createPixels(area.width, area.height), x: area.x, y: area.y };
  renderStack(group.children, surface, ctx, false);
  if (cacheable) groupContents.set(group, surface.pixels);
  return { ...surface, key: cacheable ? surface.pixels : null };
}

function contentOf(layer: Layer, surface: Surface, ctx: Context): Content | null {
  const fullDoc = { x: 0, y: 0, width: ctx.doc.width, height: ctx.doc.height };
  const surfaceArea = {
    x: surface.x,
    y: surface.y,
    width: surface.pixels.width,
    height: surface.pixels.height,
  };
  // Styles need the whole shape, not only the part being drawn.
  const styled = hasEffects(layer.effects);
  switch (layer.kind) {
    case 'pixel':
    case 'text':
    case 'shape': {
      const override = ctx.override?.id === layer.id ? ctx.override : null;
      if (override) return { ...override, key: override.pixels };
      return { pixels: layer.pixels, x: layer.x, y: layer.y, key: layer.pixels };
    }
    case 'fill':
      return fillContent(layer, styled ? fullDoc : surfaceArea, ctx.doc);
    case 'group':
      return styled
        ? groupContent(layer, fullDoc, ctx, true)
        : groupContent(layer, surfaceArea, ctx, false);
    case 'adjustment':
      return null;
  }
}

interface CachedStyle {
  mask: LayerMask | null;
  effects: Layer['effects'];
  style: StyledLayer;
  /** Offset of the pieces from the content's top-left. */
  margin: number;
}

const styles = new WeakMap<object, CachedStyle>();

/** The layer's shape: content alpha times its mask, padded for effects. */
function shapeOf(layer: Layer, content: Content, margin: number): Mask {
  const { pixels } = content;
  const width = pixels.width + margin * 2;
  const shape = createMask(width, pixels.height + margin * 2);
  const mask = layer.mask?.enabled ? effectiveMask(layer.mask) : null;
  for (let y = 0; y < pixels.height; y++) {
    for (let x = 0; x < pixels.width; x++) {
      let a = pixels.data[(y * pixels.width + x) * 4 + 3] ?? 0;
      if (!a) continue;
      if (mask && layer.mask) {
        const mx = content.x + x - layer.mask.x;
        const my = content.y + y - layer.mask.y;
        const inside = mx >= 0 && my >= 0 && mx < mask.mask.width && my < mask.mask.height;
        a = (a * (inside ? (mask.mask.data[my * mask.mask.width + mx] ?? 0) : mask.outside)) / 255;
      }
      shape.data[(y + margin) * width + x + margin] = a;
    }
  }
  return shape;
}

function styleOf(layer: Layer, content: Content): { style: StyledLayer; margin: number } {
  const cached = content.key ? styles.get(content.key) : undefined;
  if (cached?.mask === layer.mask && cached.effects === layer.effects) return cached;
  const margin = effectsMargin(layer.effects);
  const style = renderEffects(shapeOf(layer, content, margin), layer.effects);
  if (content.key)
    styles.set(content.key, { mask: layer.mask, effects: layer.effects, style, margin });
  return { style, margin };
}

function drawAdjustment(layer: AdjustmentLayer, surface: Surface): void {
  if (layer.opacity <= 0) return;
  const changed = applyAdjustment(clonePixels(surface.pixels), layer.adjustment);
  const mask = maskOption(layer, surface);
  if (layer.blendMode === 'normal') {
    const all = { x: 0, y: 0, width: surface.pixels.width, height: surface.pixels.height };
    mixInto(surface.pixels, changed, layer.opacity, all, mask);
  } else {
    blendInto(surface.pixels, changed, {
      mode: layer.blendMode,
      opacity: layer.opacity,
      mask,
      preserveAlpha: true,
    });
  }
}

/**
 * Draws one layer onto a surface, with its styles, and with any layers
 * clipped to it drawn over its content first.
 */
function drawLayer(
  layer: Layer,
  clipped: Layer[],
  surface: Surface,
  ctx: Context,
  preserveAlpha: boolean,
): void {
  const shown = clipped.filter((child) => child.visible && !ctx.hidden?.has(child.id));
  if (layer.kind === 'adjustment') {
    // Adjustments keep alpha, so there is nothing to clip to.
    drawAdjustment(layer, surface);
    for (const child of shown) drawLayer(child, [], surface, ctx, preserveAlpha);
    return;
  }
  if (
    layer.kind === 'group' &&
    layer.passThrough &&
    !layer.clipped &&
    !hasEffects(layer.effects) &&
    !shown.length
  ) {
    drawPassThrough(layer, surface, ctx);
    return;
  }
  const content = contentOf(layer, surface, ctx);
  if (!content) return;
  const style = hasEffects(layer.effects) ? styleOf(layer, content) : null;
  const piece = (pixels: Pixels, mode: BlendMode, opacity: number, target: Surface): void => {
    if (!style) return;
    blendInto(target.pixels, pixels, {
      mode,
      opacity,
      x: content.x - style.margin - target.x,
      y: content.y - style.margin - target.y,
      preserveAlpha,
    });
  };
  for (const below of style?.style.below ?? []) {
    piece(below.pixels, below.mode, below.opacity * layer.opacity, surface);
  }
  const place = (target: Surface, mode: BlendMode, opacity: number, keepAlpha: boolean): void => {
    blendInto(target.pixels, content.pixels, {
      mode,
      opacity,
      x: content.x - target.x,
      y: content.y - target.y,
      mask: maskOption(layer, target),
      preserveAlpha: keepAlpha,
    });
  };
  if (!shown.length) {
    place(surface, layer.blendMode, layer.opacity * layer.fillOpacity, preserveAlpha);
    for (const above of style?.style.above ?? []) {
      piece(above.pixels, above.mode, above.opacity * layer.opacity, surface);
    }
    return;
  }
  // A clipping group: the base and what is clipped to it are flattened
  // together, then blended as the base would be.
  const group: Surface = {
    ...surface,
    pixels: createPixels(surface.pixels.width, surface.pixels.height),
  };
  place(group, 'normal', layer.fillOpacity, false);
  for (const above of style?.style.above ?? [])
    piece(above.pixels, above.mode, above.opacity, group);
  for (const child of shown) drawLayer(child, [], group, ctx, true);
  blendInto(surface.pixels, group.pixels, {
    mode: layer.blendMode,
    opacity: layer.opacity,
    preserveAlpha,
  });
}

/** Mixes `result` into `target` by an amount and mask, alpha included. */
function lerpInto(
  target: Pixels,
  result: Pixels,
  amount: number,
  mask: BlendOptions['mask'],
): void {
  const t = target.data;
  const r = result.data;
  for (let y = 0; y < target.height; y++) {
    for (let x = 0; x < target.width; x++) {
      let k = amount;
      if (mask) {
        const mx = x - mask.x;
        const my = y - mask.y;
        const inside = mx >= 0 && my >= 0 && mx < mask.mask.width && my < mask.mask.height;
        k *= (inside ? (mask.mask.data[my * mask.mask.width + mx] ?? 0) : mask.outside) / 255;
      }
      if (k <= 0) continue;
      const i = (y * target.width + x) * 4;
      const ta = (t[i + 3] ?? 0) / 255;
      const ra = (r[i + 3] ?? 0) / 255;
      const alpha = ta + (ra - ta) * k;
      if (alpha <= 0) {
        t[i + 3] = 0;
        continue;
      }
      for (let c = 0; c < 3; c++) {
        const premultiplied =
          (t[i + c] ?? 0) * ta + ((r[i + c] ?? 0) * ra - (t[i + c] ?? 0) * ta) * k;
        t[i + c] = premultiplied / alpha;
      }
      t[i + 3] = alpha * 255;
    }
  }
}

/** A pass-through group's children blend straight into what is below. */
function drawPassThrough(group: GroupLayer, surface: Surface, ctx: Context): void {
  const mask = maskOption(group, surface);
  if (group.opacity >= 1 && !mask) {
    renderStack(group.children, surface, ctx, false);
    return;
  }
  const result: Surface = { ...surface, pixels: clonePixels(surface.pixels) };
  renderStack(group.children, result, ctx, false);
  lerpInto(surface.pixels, result.pixels, group.opacity, mask);
}

function renderStack(
  layers: Layer[],
  surface: Surface,
  ctx: Context,
  preserveAlpha: boolean,
): void {
  let i = 0;
  while (i < layers.length) {
    const layer = layers[i];
    let next = i + 1;
    while (layers[next]?.clipped) next++;
    // A clipped layer with nothing below it is drawn as if it weren't.
    const clipped = layers.slice(i + 1, next);
    i = next;
    if (!layer?.visible || ctx.hidden?.has(layer.id)) continue;
    drawLayer(layer, clipped, surface, ctx, preserveAlpha);
  }
}

/**
 * Flattens (part of) a document. The result is transparent wherever no
 * layer covers it; the caller draws a checkerboard or background there.
 */
export function renderDocument(doc: Doc, options: RenderOptions = {}): Pixels {
  const rect = options.rect ?? { x: 0, y: 0, width: doc.width, height: doc.height };
  const surface: Surface = { pixels: createPixels(rect.width, rect.height), x: rect.x, y: rect.y };
  renderStack(
    doc.layers,
    surface,
    { doc, override: options.override, hidden: options.hidden },
    false,
  );
  return surface.pixels;
}

/** Flattens a single layer on its own (for thumbnails and merging). */
export function renderLayer(doc: Doc, layer: Layer, rect?: Rect): Pixels {
  return renderDocument(
    { ...doc, layers: [{ ...layer, visible: true, clipped: false }] },
    { rect },
  );
}
