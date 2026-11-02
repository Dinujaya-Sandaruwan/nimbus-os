/**
 * Converts between Studio documents and OpenRaster stacks. Plain pixel
 * layers, groups, opacity, visibility and the common blend modes are
 * standard OpenRaster; everything else rides along in `studio:` attributes
 * so Studio gets it back exactly while other programs still see pixels.
 *
 * PNG coding needs a canvas, so it is passed in.
 */
import type { Adjustment } from '../engine/adjustments';
import { BLEND_MODES, type BlendMode } from '../engine/blend';
import { renderDocument, renderLayer } from '../engine/composite';
import {
  createGroup,
  createPixelLayer,
  newId,
  type Doc,
  type Guide,
  type Layer,
  type LayerBase,
  type LayerMask,
} from '../engine/document';
import type { Mask } from '../engine/mask';
import type { OraDocument, OraLayerNode, OraNode, OraStackNode } from '../engine/ora';
import { createPixels, type Pixels } from '../engine/pixels';
import { resizePixels } from '../engine/transform';

export interface PngCodec {
  encode: (pixels: Pixels) => Promise<Uint8Array>;
  decode: (bytes: Uint8Array) => Promise<Pixels>;
}

/** Guides aren't part of OpenRaster, so they ride along in their own file. */
const GUIDES_FILE = 'data/guides.json';

/** Blend modes OpenRaster names; the rest fall back to normal elsewhere. */
const ORA_OPS: Partial<Record<BlendMode, string>> = {
  normal: 'svg:src-over',
  multiply: 'svg:multiply',
  screen: 'svg:screen',
  overlay: 'svg:overlay',
  darken: 'svg:darken',
  lighten: 'svg:lighten',
  'color-dodge': 'svg:color-dodge',
  'color-burn': 'svg:color-burn',
  'hard-light': 'svg:hard-light',
  'soft-light': 'svg:soft-light',
  difference: 'svg:difference',
  exclusion: 'svg:exclusion',
  hue: 'svg:hue',
  saturation: 'svg:saturation',
  color: 'svg:color',
  luminosity: 'svg:luminosity',
  'linear-dodge': 'svg:plus',
};

const modeFromOp = (op: string): BlendMode =>
  (Object.entries(ORA_OPS).find(([, value]) => value === op)?.[0] as BlendMode | undefined) ??
  'normal';

const THUMBNAIL = 256;

function maskToPixels(mask: Mask): Pixels {
  const pixels = createPixels(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) {
    const v = mask.data[i] ?? 0;
    pixels.data.set([v, v, v, 255], i * 4);
  }
  return pixels;
}

function pixelsToMask(pixels: Pixels): Mask {
  const data = new Uint8Array(pixels.width * pixels.height);
  for (let i = 0; i < data.length; i++) data[i] = pixels.data[i * 4] ?? 0;
  return { width: pixels.width, height: pixels.height, data };
}

/* ------------------------------------------------------------- writing */

interface Writer {
  doc: Doc;
  codec: PngCodec;
  files: Map<string, Uint8Array>;
}

async function commonAttributes(layer: Layer, writer: Writer): Promise<Record<string, string>> {
  const attributes: Record<string, string> = { 'studio:id': layer.id };
  if (!(layer.blendMode in ORA_OPS)) attributes['studio:blend'] = layer.blendMode;
  if (layer.fillOpacity !== 1) attributes['studio:fill-opacity'] = String(layer.fillOpacity);
  if (layer.clipped) attributes['studio:clipped'] = 'true';
  const { pixels: lockPixels, position, transparency } = layer.locks;
  if (lockPixels || position || transparency)
    attributes['studio:locks'] = JSON.stringify(layer.locks);
  if (Object.keys(layer.effects).length)
    attributes['studio:effects'] = JSON.stringify(layer.effects);
  if (layer.mask) {
    const src = `data/mask-${layer.id}.png`;
    writer.files.set(src, await writer.codec.encode(maskToPixels(layer.mask.mask)));
    const { mask: _pixels, ...rest } = layer.mask;
    attributes['studio:mask'] = JSON.stringify({ ...rest, src });
  }
  return attributes;
}

async function writeLayer(layer: Layer, writer: Writer): Promise<OraNode> {
  const attributes = await commonAttributes(layer, writer);
  const base = {
    name: layer.name,
    opacity: layer.opacity,
    visible: layer.visible,
    compositeOp: ORA_OPS[layer.blendMode] ?? 'svg:src-over',
  };
  if (layer.kind === 'group') {
    const children: OraNode[] = [];
    for (const child of [...layer.children].reverse())
      children.push(await writeLayer(child, writer));
    const stack: OraStackNode = {
      ...base,
      type: 'stack',
      x: 0,
      y: 0,
      isolation: layer.passThrough ? 'auto' : 'isolate',
      children,
      attributes: { ...attributes, 'studio:expanded': String(layer.expanded) },
    };
    return stack;
  }
  let pixels: Pixels;
  let x = 0;
  let y = 0;
  switch (layer.kind) {
    case 'adjustment':
      attributes['studio:kind'] = 'adjustment';
      attributes['studio:adjustment'] = JSON.stringify(layer.adjustment);
      pixels = createPixels(1, 1);
      break;
    case 'fill':
      attributes['studio:kind'] = 'fill';
      attributes['studio:fill'] = JSON.stringify(layer.fill);
      // Other programs see the fill as pixels.
      pixels = renderLayer(writer.doc, {
        ...layer,
        mask: null,
        effects: {},
        opacity: 1,
        blendMode: 'normal',
      });
      break;
    default:
      if (layer.kind === 'text') {
        attributes['studio:kind'] = 'text';
        attributes['studio:text'] = JSON.stringify(layer.text);
      } else if (layer.kind === 'shape') {
        attributes['studio:kind'] = 'shape';
        attributes['studio:shape'] = JSON.stringify(layer.shape);
      }
      ({ pixels, x, y } = layer);
  }
  const src = `data/${layer.id}.png`;
  writer.files.set(src, await writer.codec.encode(pixels));
  const node: OraLayerNode = { ...base, type: 'layer', x, y, src, attributes };
  return node;
}

export async function docToOra(doc: Doc, codec: PngCodec): Promise<OraDocument> {
  const writer: Writer = { doc, codec, files: new Map() };
  const children: OraNode[] = [];
  for (const layer of [...doc.layers].reverse()) children.push(await writeLayer(layer, writer));
  const merged = renderDocument(doc);
  writer.files.set('mergedimage.png', await codec.encode(merged));
  if (doc.guides.length) {
    writer.files.set(GUIDES_FILE, new TextEncoder().encode(JSON.stringify(doc.guides)));
  }
  const scale = Math.min(1, THUMBNAIL / Math.max(doc.width, doc.height));
  const thumbnail = resizePixels(
    merged,
    Math.max(1, Math.round(doc.width * scale)),
    Math.max(1, Math.round(doc.height * scale)),
  );
  writer.files.set('Thumbnails/thumbnail.png', await codec.encode(thumbnail));
  return {
    width: doc.width,
    height: doc.height,
    xres: doc.resolution,
    yres: doc.resolution,
    children,
    files: writer.files,
  };
}

/* ------------------------------------------------------------- reading */

function parse(value: string | undefined): unknown {
  if (value === undefined) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function readPixels(ora: OraDocument, src: string, codec: PngCodec): Promise<Pixels> {
  const bytes = ora.files.get(src);
  return bytes ? codec.decode(bytes) : createPixels(1, 1);
}

async function readBase(
  node: OraNode,
  ora: OraDocument,
  codec: PngCodec,
): Promise<Omit<LayerBase, 'name'>> {
  const a = node.attributes;
  const blend = a['studio:blend'] as BlendMode | undefined;
  let mask: LayerMask | null = null;
  const maskInfo = parse(a['studio:mask']) as (Omit<LayerMask, 'mask'> & { src: string }) | null;
  if (maskInfo) {
    const { src, ...rest } = maskInfo;
    mask = { ...rest, mask: pixelsToMask(await readPixels(ora, src, codec)) };
  }
  return {
    id: a['studio:id'] ?? newId(),
    visible: node.visible,
    opacity: node.opacity,
    fillOpacity: Number(a['studio:fill-opacity'] ?? 1),
    blendMode: blend && BLEND_MODES.includes(blend) ? blend : modeFromOp(node.compositeOp),
    clipped: a['studio:clipped'] === 'true',
    locks: (parse(a['studio:locks']) as LayerBase['locks'] | null) ?? {
      pixels: false,
      position: false,
      transparency: false,
    },
    mask,
    effects: (parse(a['studio:effects']) as LayerBase['effects'] | null) ?? {},
  };
}

async function readNode(node: OraNode, ora: OraDocument, codec: PngCodec): Promise<Layer> {
  const base = { ...(await readBase(node, ora, codec)), name: node.name };
  const a = node.attributes;
  if (node.type === 'stack') {
    const children: Layer[] = [];
    for (const child of [...node.children].reverse())
      children.push(await readNode(child, ora, codec));
    return {
      ...createGroup(node.name, children),
      ...base,
      passThrough: node.isolation === 'auto',
      expanded: a['studio:expanded'] !== 'false',
    };
  }
  const kind = a['studio:kind'];
  if (kind === 'adjustment') {
    const adjustment = parse(a['studio:adjustment']) as Adjustment | null;
    if (adjustment) return { ...base, kind: 'adjustment', adjustment };
  }
  if (kind === 'fill') {
    const fill = parse(a['studio:fill']) as Extract<Layer, { kind: 'fill' }>['fill'] | null;
    if (fill) return { ...base, kind: 'fill', fill };
  }
  const pixels = await readPixels(ora, node.src, codec);
  const raster = { ...createPixelLayer(node.name, pixels, node.x, node.y), ...base };
  if (kind === 'text') {
    const text = parse(a['studio:text']) as Extract<Layer, { kind: 'text' }>['text'] | null;
    if (text) return { ...raster, kind: 'text', text };
  }
  if (kind === 'shape') {
    const shape = parse(a['studio:shape']) as Extract<Layer, { kind: 'shape' }>['shape'] | null;
    if (shape) return { ...raster, kind: 'shape', shape };
  }
  return raster;
}

function readGuides(ora: OraDocument): Guide[] {
  const bytes = ora.files.get(GUIDES_FILE);
  if (!bytes) return [];
  const list = parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(list)) return [];
  return (list as Partial<Guide>[]).flatMap((guide) =>
    (guide.orientation === 'horizontal' || guide.orientation === 'vertical') &&
    typeof guide.position === 'number'
      ? [{ id: newId(), orientation: guide.orientation, position: guide.position }]
      : [],
  );
}

export async function oraToDoc(ora: OraDocument, codec: PngCodec): Promise<Doc> {
  const layers: Layer[] = [];
  for (const node of [...ora.children].reverse()) layers.push(await readNode(node, ora, codec));
  return {
    width: ora.width,
    height: ora.height,
    resolution: ora.xres || 72,
    layers,
    activeId: layers.at(-1)?.id ?? null,
    selection: null,
    guides: readGuides(ora),
  };
}
