/**
 * Operations on the whole image: its size, the canvas around it, turning,
 * flipping, cropping and trimming. Each moves every layer, mask, guide
 * and the selection together, and returns a new document.
 */
import type { RGB } from './color';
import { renderDocument } from './composite';
import {
  opaqueBounds,
  type Doc,
  type Layer,
  type LayerMask,
  type PixelLayer,
  type RasterLayer,
} from './document';
import type { Mask } from './mask';
import { createPixels, cropPixels, fillPixels, type Pixels, type Point, type Rect } from './pixels';
import {
  flipPixels,
  rectQuad,
  resizePixels,
  rotateQuarter,
  transformPixels,
  type Interpolation,
} from './transform';

/** A mask as pixels (value in alpha), so pixel geometry applies to it. */
function maskPixels(mask: Mask, invert: boolean): Pixels {
  const out = createPixels(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) {
    const v = mask.data[i] ?? 0;
    out.data.set([255, 255, 255, invert ? 255 - v : v], i * 4);
  }
  return out;
}

function pixelsMask(pixels: Pixels, invert: boolean): Mask {
  const data = new Uint8Array(pixels.width * pixels.height);
  for (let i = 0; i < data.length; i++) {
    const v = pixels.data[i * 4 + 3] ?? 0;
    data[i] = invert ? 255 - v : v;
  }
  return { width: pixels.width, height: pixels.height, data };
}

/** Where a buffer lands after a geometric change, and the new buffer. */
interface Placed {
  pixels: Pixels;
  x: number;
  y: number;
}

type Geometry = (pixels: Pixels, x: number, y: number) => Placed;

function mapMask(layerMask: LayerMask, geometry: Geometry): LayerMask {
  // Invert masks that reveal beyond their edges, so new areas stay revealed.
  const invert = layerMask.outside > 127;
  const placed = geometry(maskPixels(layerMask.mask, invert), layerMask.x, layerMask.y);
  return { ...layerMask, mask: pixelsMask(placed.pixels, invert), x: placed.x, y: placed.y };
}

/** Text that is turned or flipped can't stay editable; it becomes pixels. */
function asPixels(layer: RasterLayer): RasterLayer {
  if (layer.kind !== 'text') return layer;
  const { text: _text, ...rest } = layer;
  const pixelLayer: PixelLayer = { ...rest, kind: 'pixel' };
  return pixelLayer;
}

interface LayerMapping {
  geometry: Geometry;
  /** Moves a shape's box and turns it, or null to rasterise shapes. */
  shape: ((box: Rect) => { box: Rect; rotation: number }) | null;
  /** Scales text, or null to rasterise text. */
  textScale: number | null;
  /** Maps a document point (for text anchors). */
  point: (p: Point) => Point;
}

function mapLayer(layer: Layer, mapping: LayerMapping): Layer {
  const mask = layer.mask ? mapMask(layer.mask, mapping.geometry) : null;
  switch (layer.kind) {
    case 'group':
      return { ...layer, mask, children: layer.children.map((child) => mapLayer(child, mapping)) };
    case 'adjustment':
    case 'fill':
      return { ...layer, mask };
    default: {
      const placed = mapping.geometry(layer.pixels, layer.x, layer.y);
      let raster: RasterLayer = { ...layer, mask, ...placed };
      if (raster.kind === 'shape') {
        if (mapping.shape) {
          const { box, rotation } = mapping.shape(raster.shape.box);
          raster = {
            ...raster,
            shape: { ...raster.shape, box, rotation: raster.shape.rotation + rotation },
          };
        }
      } else if (raster.kind === 'text') {
        const scale = mapping.textScale;
        if (scale === null) raster = asPixels(raster);
        else {
          const anchor = mapping.point({ x: raster.text.x, y: raster.text.y });
          raster = {
            ...raster,
            text: {
              ...raster.text,
              ...anchor,
              size: raster.text.size * scale,
              boxWidth: raster.text.boxWidth === null ? null : raster.text.boxWidth * scale,
            },
          };
        }
      }
      return raster;
    }
  }
}

function mapDoc(
  doc: Doc,
  width: number,
  height: number,
  mapping: LayerMapping,
  selection: (mask: Mask) => Mask | null,
  guide: (orientation: 'horizontal' | 'vertical', position: number) => number | null,
): Doc {
  return {
    ...doc,
    width,
    height,
    layers: doc.layers.map((layer) => mapLayer(layer, mapping)),
    selection: doc.selection ? selection(doc.selection) : null,
    guides: doc.guides.flatMap((g) => {
      const position = guide(g.orientation, g.position);
      return position === null ? [] : [{ ...g, position }];
    }),
  };
}

/** Image Size: scales everything by the same factors. */
export function resizeImage(
  doc: Doc,
  width: number,
  height: number,
  method: Interpolation = 'bicubic',
): Doc {
  const sx = width / doc.width;
  const sy = height / doc.height;
  const geometry: Geometry = (pixels, x, y) => {
    const nx = Math.round(x * sx);
    const ny = Math.round(y * sy);
    const w = Math.max(1, Math.round((x + pixels.width) * sx) - nx);
    const h = Math.max(1, Math.round((y + pixels.height) * sy) - ny);
    return { pixels: resizePixels(pixels, w, h, method), x: nx, y: ny };
  };
  const point = (p: Point): Point => ({ x: p.x * sx, y: p.y * sy });
  return mapDoc(
    doc,
    width,
    height,
    {
      geometry,
      shape: (box) => ({
        box: { x: box.x * sx, y: box.y * sy, width: box.width * sx, height: box.height * sy },
        rotation: 0,
      }),
      textScale: Math.sqrt(sx * sy),
      point,
    },
    (mask) => pixelsMask(resizePixels(maskPixels(mask, false), width, height, method), false),
    (orientation, position) => position * (orientation === 'vertical' ? sx : sy),
  );
}

export type Anchor =
  | 'top-left'
  | 'top'
  | 'top-right'
  | 'left'
  | 'center'
  | 'right'
  | 'bottom-left'
  | 'bottom'
  | 'bottom-right';

/** Where the old canvas sits in a new one of a different size. */
export function anchorOffset(
  anchor: Anchor,
  from: { width: number; height: number },
  to: { width: number; height: number },
): Point {
  const column = anchor.endsWith('left') ? 0 : anchor.endsWith('right') ? 1 : 0.5;
  const row = anchor.startsWith('top') ? 0 : anchor.startsWith('bottom') ? 1 : 0.5;
  return {
    x: Math.round((to.width - from.width) * column),
    y: Math.round((to.height - from.height) * row),
  };
}

function shiftMask(mask: Mask, dx: number, dy: number, width: number, height: number): Mask {
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= mask.height) continue;
    for (let x = 0; x < width; x++) {
      const sx = x - dx;
      if (sx >= 0 && sx < mask.width) out[y * width + x] = mask.data[sy * mask.width + sx] ?? 0;
    }
  }
  return { width, height, data: out };
}

/** Moves the canvas edges; layers keep their pixels and just shift. */
function recanvas(doc: Doc, width: number, height: number, dx: number, dy: number): Doc {
  const shift = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
  return mapDoc(
    doc,
    width,
    height,
    {
      geometry: (pixels, x, y) => ({ pixels, x: x + dx, y: y + dy }),
      shape: (box) => ({ box: { ...box, ...shift(box) }, rotation: 0 }),
      textScale: 1,
      point: shift,
    },
    (mask) => shiftMask(mask, dx, dy, width, height),
    (orientation, position) => {
      const moved = position + (orientation === 'vertical' ? dx : dy);
      const limit = orientation === 'vertical' ? width : height;
      return moved < 0 || moved > limit ? null : moved;
    },
  );
}

/**
 * Canvas Size. With a fill colour, the bottom pixel layer is extended
 * with it into the new area, as Photoshop does with the background.
 */
export function resizeCanvas(
  doc: Doc,
  width: number,
  height: number,
  anchor: Anchor,
  fill: RGB | null = null,
): Doc {
  const { x: dx, y: dy } = anchorOffset(anchor, doc, { width, height });
  const next = recanvas(doc, width, height, dx, dy);
  const bottom = next.layers[0];
  if (!fill || bottom?.kind !== 'pixel') return next;
  const extended = fillPixels(createPixels(width, height), fill.r, fill.g, fill.b);
  const old = cropPixels(bottom.pixels, { x: -bottom.x, y: -bottom.y, width, height });
  // The layer's own pixels over the fill.
  for (let i = 0; i < old.data.length; i += 4) {
    const a = (old.data[i + 3] ?? 0) / 255;
    if (!a) continue;
    for (let c = 0; c < 3; c++) {
      extended.data[i + c] = (old.data[i + c] ?? 0) * a + (extended.data[i + c] ?? 0) * (1 - a);
    }
  }
  return {
    ...next,
    layers: [{ ...bottom, pixels: extended, x: 0, y: 0 }, ...next.layers.slice(1)],
  };
}

/** Crop to a rectangle; `deletePixels` also cuts layers down to it. */
export function cropImage(doc: Doc, rect: Rect, deletePixels = true): Doc {
  const x = Math.round(rect.x);
  const y = Math.round(rect.y);
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  const next = recanvas(doc, width, height, -x, -y);
  if (!deletePixels) return next;
  const cut = (layer: Layer): Layer => {
    if (layer.kind === 'group') return { ...layer, children: layer.children.map(cut) };
    if (layer.kind !== 'pixel') return layer;
    return {
      ...layer,
      pixels: cropPixels(layer.pixels, { x: -layer.x, y: -layer.y, width, height }),
      x: 0,
      y: 0,
    };
  };
  return { ...next, layers: next.layers.map(cut) };
}

/** Rotates the whole image by quarter turns clockwise. */
export function rotateImage(doc: Doc, turns: 1 | 2 | 3): Doc {
  const w = doc.width;
  const h = doc.height;
  const width = turns % 2 ? h : w;
  const height = turns % 2 ? w : h;
  // Where a document point goes.
  const point = (p: Point): Point =>
    turns === 1
      ? { x: h - p.y, y: p.x }
      : turns === 2
        ? { x: w - p.x, y: h - p.y }
        : { x: p.y, y: w - p.x };
  const box = (r: Rect): Rect => {
    const a = point({ x: r.x, y: r.y });
    const b = point({ x: r.x + r.width, y: r.y + r.height });
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(b.x - a.x),
      height: Math.abs(b.y - a.y),
    };
  };
  const geometry: Geometry = (pixels, x, y) => {
    const placed = box({ x, y, width: pixels.width, height: pixels.height });
    return { pixels: rotateQuarter(pixels, turns), x: placed.x, y: placed.y };
  };
  return mapDoc(
    doc,
    width,
    height,
    {
      geometry,
      // A turned box keeps its centre; the shape turns about it.
      shape: (r) => {
        const centre = point({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
        return {
          box: {
            x: centre.x - r.width / 2,
            y: centre.y - r.height / 2,
            width: r.width,
            height: r.height,
          },
          rotation: turns * 90,
        };
      },
      textScale: null,
      point,
    },
    (mask) => pixelsMask(rotateQuarter(maskPixels(mask, false), turns), false),
    (orientation, position) =>
      turns === 2 ? (orientation === 'vertical' ? w - position : h - position) : null,
  );
}

export function flipImage(doc: Doc, horizontal: boolean): Doc {
  const { width, height } = doc;
  const point = (p: Point): Point =>
    horizontal ? { x: width - p.x, y: p.y } : { x: p.x, y: height - p.y };
  return mapDoc(
    doc,
    width,
    height,
    {
      geometry: (pixels, x, y) => ({
        pixels: flipPixels(pixels, horizontal),
        x: horizontal ? width - x - pixels.width : x,
        y: horizontal ? y : height - y - pixels.height,
      }),
      shape: (r) => ({
        box: horizontal ? { ...r, x: width - r.x - r.width } : { ...r, y: height - r.y - r.height },
        rotation: 0,
      }),
      textScale: null,
      point,
    },
    (mask) => pixelsMask(flipPixels(maskPixels(mask, false), horizontal), false),
    (orientation, position) =>
      horizontal === (orientation === 'vertical')
        ? (horizontal ? width : height) - position
        : position,
  );
}

/** Rotates by any angle, growing the canvas to fit. */
export function rotateImageBy(doc: Doc, degrees: number, method: Interpolation = 'bicubic'): Doc {
  const corners = rectQuad(
    { x: 0, y: 0, width: doc.width, height: doc.height },
    { angle: degrees },
  );
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const left = Math.floor(Math.min(...xs) + 1e-6);
  const top = Math.floor(Math.min(...ys) + 1e-6);
  const width = Math.ceil(Math.max(...xs) - 1e-6) - left;
  const height = Math.ceil(Math.max(...ys) - 1e-6) - top;
  const cx = doc.width / 2;
  const cy = doc.height / 2;
  const radians = (degrees * Math.PI) / 180;
  const point = (p: Point): Point => ({
    x: cx + (p.x - cx) * Math.cos(radians) - (p.y - cy) * Math.sin(radians) - left,
    y: cy + (p.x - cx) * Math.sin(radians) + (p.y - cy) * Math.cos(radians) - top,
  });
  const geometry: Geometry = (pixels, x, y) => {
    const quad = rectQuad(
      { x, y, width: pixels.width, height: pixels.height },
      { angle: degrees, cx, cy },
    );
    const moved = quad.map((p) => ({ x: p.x - left, y: p.y - top })) as [
      Point,
      Point,
      Point,
      Point,
    ];
    return transformPixels(pixels, moved, method);
  };
  return mapDoc(
    doc,
    width,
    height,
    {
      geometry,
      shape: (r) => {
        const centre = point({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
        return {
          box: {
            x: centre.x - r.width / 2,
            y: centre.y - r.height / 2,
            width: r.width,
            height: r.height,
          },
          rotation: degrees,
        };
      },
      textScale: null,
      point,
    },
    () => null,
    () => null,
  );
}

/** What Trim cuts away. */
export type TrimBasis = 'transparent' | 'top-left' | 'bottom-right';

/** The part of the image that Trim would keep, or null if it is all trimmed. */
export function trimBounds(doc: Doc, basis: TrimBasis): Rect | null {
  const flat = renderDocument(doc);
  if (basis === 'transparent') return opaqueBounds(flat);
  const { width, height, data } = flat;
  const corner = basis === 'top-left' ? 0 : (width * height - 1) * 4;
  const reference = Array.from(data.subarray(corner, corner + 4));
  const differs = createPixels(width, height);
  for (let i = 0; i < width * height; i++) {
    const same = reference.every((v, c) => Math.abs(v - (data[i * 4 + c] ?? 0)) <= 2);
    if (!same) differs.data[i * 4 + 3] = 255;
  }
  return opaqueBounds(differs);
}

export function trimImage(doc: Doc, basis: TrimBasis): Doc {
  const bounds = trimBounds(doc, basis);
  return bounds ? cropImage(doc, bounds) : doc;
}

/** Grows the canvas to show every layer's pixels (Reveal All). */
export function revealAll(doc: Doc): Doc {
  let x0 = 0;
  let y0 = 0;
  let x1 = doc.width;
  let y1 = doc.height;
  const visit = (layers: Layer[]): void => {
    for (const layer of layers) {
      if (layer.kind === 'group') visit(layer.children);
      else if (layer.kind === 'pixel' || layer.kind === 'text' || layer.kind === 'shape') {
        x0 = Math.min(x0, layer.x);
        y0 = Math.min(y0, layer.y);
        x1 = Math.max(x1, layer.x + layer.pixels.width);
        y1 = Math.max(y1, layer.y + layer.pixels.height);
      }
    }
  };
  visit(doc.layers);
  return recanvas(doc, x1 - x0, y1 - y0, -x0, -y0);
}
