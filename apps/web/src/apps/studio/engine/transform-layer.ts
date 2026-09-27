/**
 * Free Transform on layers: lifting the selected pixels onto a floating
 * layer, warping them onto a box, and putting them back.
 */
import { blendInto } from './blend';
import {
  createPixelLayer,
  ensureCovers,
  findLayer,
  insertAbove,
  isRaster,
  opaqueBounds,
  removeLayer,
  trimLayer,
  updateLayer,
  type Doc,
  type LayerMask,
  type PixelLayer,
  type RasterLayer,
} from './document';
import { splitBySelection } from './layer-ops';
import { maskBounds, translateMask, type Mask } from './mask';
import { cropPixels, createPixels, intersectRect, type Pixels, type Rect } from './pixels';
import { quadMapper, rectToQuad, transformMask, wholeTranslation, type Quad } from './quad';
import { transformPixels, type Interpolation } from './transform';

/** The id of the floating layer that lifted pixels sit on. */
export const FLOATING_ID = 'studio-floating';

export interface Lifted {
  /** The document with the floating layer above its source. */
  base: Doc;
  source: Pixels;
  rect: Rect;
}

/**
 * Lifts the selected part of a pixel layer onto a floating layer; with
 * `keepOriginal` the layer keeps its copy (Alt-drag duplicates). The box
 * is the selection's bounds, so the selection can follow the transform.
 */
export function liftSelection(doc: Doc, layer: PixelLayer, keepOriginal: boolean): Lifted | null {
  const selection = doc.selection;
  if (!selection) return null;
  const bounds = maskBounds(selection);
  if (!bounds) return null;
  const { inside, outside } = splitBySelection(layer, selection);
  const local = intersectRect(
    { x: bounds.x - layer.x, y: bounds.y - layer.y, width: bounds.width, height: bounds.height },
    layer.pixels.width,
    layer.pixels.height,
  );
  if (!local) return null;
  const source = cropPixels(inside, local);
  if (!opaqueBounds(source)) return null;
  const rect = {
    x: local.x + layer.x,
    y: local.y + layer.y,
    width: local.width,
    height: local.height,
  };
  const floating: PixelLayer = {
    ...createPixelLayer('Floating Selection', source, rect.x, rect.y),
    id: FLOATING_ID,
    opacity: layer.opacity,
    blendMode: layer.blendMode,
  };
  let layers = doc.layers;
  if (!keepOriginal) layers = updateLayer(layers, layer.id, () => ({ ...layer, pixels: outside }));
  layers = insertAbove(layers, floating, layer.id);
  return { base: { ...doc, layers }, source, rect };
}

/** A whole raster layer's content and where it sits, or null when it is empty. */
export function layerContent(layer: RasterLayer): { source: Pixels; rect: Rect } | null {
  const bounds = opaqueBounds(layer.pixels);
  if (!bounds) return null;
  const whole = bounds.width === layer.pixels.width && bounds.height === layer.pixels.height;
  return {
    source: whole ? layer.pixels : cropPixels(layer.pixels, bounds),
    rect: {
      x: layer.x + bounds.x,
      y: layer.y + bounds.y,
      width: bounds.width,
      height: bounds.height,
    },
  };
}

export interface Placed {
  pixels: Pixels;
  x: number;
  y: number;
}

/** `source` (covering `rect`) warped onto `quad`. Plain moves keep the pixels as they are. */
export function placePixels(source: Pixels, rect: Rect, quad: Quad, method: Interpolation): Placed {
  const shift = wholeTranslation(rect, quad);
  if (shift) return { pixels: source, x: rect.x + shift.x, y: rect.y + shift.y };
  return transformPixels(source, quad, method);
}

/**
 * Warps a layer mask the way its layer was warped. Masks that reveal
 * beyond their edges are warped inverted, so their outside stays revealed.
 */
export function transformLayerMask(
  layerMask: LayerMask,
  rect: Rect,
  quad: Quad,
  method: Interpolation,
): LayerMask {
  const { mask, outside } = layerMask;
  const invert = outside >= 128;
  const pixels = createPixels(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) {
    const v = mask.data[i] ?? 0;
    pixels.data[i * 4 + 3] = invert ? 255 - v : v;
  }
  const map = quadMapper(rect, quad);
  const maskQuad = rectToQuad({
    x: layerMask.x,
    y: layerMask.y,
    width: mask.width,
    height: mask.height,
  }).map(map) as Quad;
  const warped = transformPixels(pixels, maskQuad, method);
  const out: Mask = {
    width: warped.pixels.width,
    height: warped.pixels.height,
    data: new Uint8Array(warped.pixels.width * warped.pixels.height),
  };
  for (let i = 0; i < out.data.length; i++) {
    const v = warped.pixels.data[i * 4 + 3] ?? 0;
    out.data[i] = invert ? 255 - v : v;
  }
  return { ...layerMask, mask: out, x: warped.x, y: warped.y };
}

export interface TransformJob {
  base: Doc;
  layerId: string;
  targetId: string;
  source: Pixels;
  sourceRect: Rect;
  quad: Quad;
  floating: boolean;
  selection: Mask | null;
}

/** The document once the transform is applied. */
export function finishTransform(job: TransformJob, method: Interpolation): Doc {
  const { base, sourceRect, quad } = job;
  const placed = placePixels(job.source, sourceRect, quad, method);
  const moved = wholeTranslation(sourceRect, quad);
  let layers = base.layers;
  if (job.floating) {
    const target = findLayer(layers, job.targetId);
    layers = removeLayer(layers, job.layerId);
    if (target?.kind === 'pixel') {
      const grown = ensureCovers(target, {
        x: placed.x,
        y: placed.y,
        width: placed.pixels.width,
        height: placed.pixels.height,
      });
      const pixels = createPixels(grown.pixels.width, grown.pixels.height);
      pixels.data.set(grown.pixels.data);
      blendInto(pixels, placed.pixels, {
        mode: 'normal',
        opacity: 1,
        x: placed.x - grown.x,
        y: placed.y - grown.y,
      });
      layers = updateLayer(layers, target.id, () => trimLayer({ ...grown, pixels }));
    }
  } else {
    layers = updateLayer(layers, job.targetId, (layer) => {
      if (!isRaster(layer)) return layer;
      let mask = layer.mask;
      if (mask?.linked) {
        mask = moved
          ? { ...mask, x: mask.x + moved.x, y: mask.y + moved.y }
          : transformLayerMask(mask, sourceRect, quad, method);
      }
      return { ...layer, pixels: placed.pixels, x: placed.x, y: placed.y, mask };
    });
  }
  let selection = base.selection;
  if (job.selection) {
    selection = moved
      ? translateMask(job.selection, moved.x, moved.y)
      : transformMask(job.selection, sourceRect, quad, 'bilinear');
  }
  return { ...base, layers, selection, activeId: job.targetId };
}
