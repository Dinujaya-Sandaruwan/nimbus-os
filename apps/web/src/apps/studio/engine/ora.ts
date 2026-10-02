/**
 * OpenRaster (.ora): a zip of PNG layers and a stack.xml describing them,
 * readable by GIMP, Krita and MyPaint. Studio keeps what OpenRaster has no
 * words for (text, adjustment layers, masks, styles) in `studio:`
 * attributes, which other programs ignore.
 */
import { readZip, writeZip, ZipError, type ZipEntry } from '@/lib/zip';

export const ORA_MIMETYPE = 'image/openraster';
export const STUDIO_NAMESPACE = 'https://nimbus-os.app/studio';

interface OraNodeBase {
  name: string;
  x: number;
  y: number;
  opacity: number;
  visible: boolean;
  /** e.g. `svg:src-over`, `svg:multiply`. */
  compositeOp: string;
  /** Other attributes, such as `studio:kind`, by qualified name. */
  attributes: Record<string, string>;
}

export interface OraLayerNode extends OraNodeBase {
  type: 'layer';
  /** Path of the layer's PNG in the zip. */
  src: string;
}

export interface OraStackNode extends OraNodeBase {
  type: 'stack';
  isolation: 'isolate' | 'auto';
  /** Topmost first, as in stack.xml. */
  children: OraNode[];
}

export type OraNode = OraLayerNode | OraStackNode;

export interface OraDocument {
  width: number;
  height: number;
  xres: number;
  yres: number;
  /** Topmost first. */
  children: OraNode[];
  /** Every other file: layer PNGs, mergedimage.png, Thumbnails/thumbnail.png… */
  files: Map<string, Uint8Array>;
}

function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '&#10;')
    .replace(/\r/g, '&#13;')
    .replace(/\t/g, '&#9;');
}

function attributesOf(pairs: [string, string | number][]): string {
  return pairs.map(([key, value]) => ` ${key}="${escape(String(value))}"`).join('');
}

function nodeAttributes(node: OraNode): [string, string | number][] {
  return [
    ['name', node.name],
    ['x', Math.round(node.x)],
    ['y', Math.round(node.y)],
    ['opacity', Number(node.opacity.toFixed(4))],
    ['visibility', node.visible ? 'visible' : 'hidden'],
    ['composite-op', node.compositeOp],
    ...Object.entries(node.attributes),
  ];
}

function writeNode(node: OraNode, indent: string): string {
  if (node.type === 'layer') {
    return `${indent}<layer${attributesOf([...nodeAttributes(node), ['src', node.src]])}/>\n`;
  }
  const inner = node.children.map((child) => writeNode(child, `${indent}  `)).join('');
  return `${indent}<stack${attributesOf([...nodeAttributes(node), ['isolation', node.isolation]])}>\n${inner}${indent}</stack>\n`;
}

export function stackXml(doc: OraDocument): string {
  const header = attributesOf([
    ['version', '0.0.6'],
    ['w', doc.width],
    ['h', doc.height],
    ['xres', doc.xres],
    ['yres', doc.yres],
    ['xmlns:studio', STUDIO_NAMESPACE],
  ]);
  const layers = doc.children.map((child) => writeNode(child, '    ')).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<image${header}>\n  <stack>\n${layers}  </stack>\n</image>\n`;
}

export async function writeOra(doc: OraDocument): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [
    { name: 'mimetype', data: encoder.encode(ORA_MIMETYPE), store: true },
    { name: 'stack.xml', data: encoder.encode(stackXml(doc)) },
  ];
  for (const [name, data] of doc.files) {
    // PNGs are compressed already.
    entries.push({ name, data, store: name.endsWith('.png') });
  }
  return writeZip(entries);
}

const STANDARD = new Set([
  'name',
  'x',
  'y',
  'opacity',
  'visibility',
  'composite-op',
  'src',
  'isolation',
  'selected',
]);

function readNode(element: Element): OraNode | null {
  const tag = element.localName;
  if (tag !== 'layer' && tag !== 'stack') return null;
  const attributes: Record<string, string> = {};
  for (const attribute of Array.from(element.attributes)) {
    if (!STANDARD.has(attribute.name) && !attribute.name.startsWith('xmlns')) {
      attributes[attribute.name] = attribute.value;
    }
  }
  const number = (name: string, fallback: number): number => {
    const value = Number(element.getAttribute(name));
    return element.hasAttribute(name) && Number.isFinite(value) ? value : fallback;
  };
  const base = {
    name: element.getAttribute('name') ?? '',
    x: number('x', 0),
    y: number('y', 0),
    opacity: Math.min(1, Math.max(0, number('opacity', 1))),
    visible: element.getAttribute('visibility') !== 'hidden',
    compositeOp: element.getAttribute('composite-op') ?? 'svg:src-over',
    attributes,
  };
  if (tag === 'layer') {
    const src = element.getAttribute('src');
    return src ? { ...base, type: 'layer', src } : null;
  }
  return {
    ...base,
    type: 'stack',
    isolation: element.getAttribute('isolation') === 'isolate' ? 'isolate' : 'auto',
    children: readChildren(element),
  };
}

function readChildren(element: Element): OraNode[] {
  return Array.from(element.children)
    .map(readNode)
    .filter((node): node is OraNode => node !== null);
}

export class OraError extends Error {}

export async function readOra(bytes: Uint8Array): Promise<OraDocument> {
  let files: Map<string, Uint8Array>;
  try {
    files = await readZip(bytes);
  } catch (error) {
    throw new OraError(error instanceof ZipError ? error.message : 'Not an OpenRaster file');
  }
  const stack = files.get('stack.xml');
  if (!stack) throw new OraError('The file has no stack.xml, so it isn’t an OpenRaster image');
  const xml = new DOMParser().parseFromString(new TextDecoder().decode(stack), 'application/xml');
  const image = xml.documentElement;
  if (image.localName !== 'image' || xml.getElementsByTagName('parsererror').length) {
    throw new OraError('The image description is damaged');
  }
  const width = Number(image.getAttribute('w'));
  const height = Number(image.getAttribute('h'));
  if (!(width > 0 && height > 0)) throw new OraError('The image has no size');
  const root = Array.from(image.children).find((child) => child.localName === 'stack');
  files.delete('mimetype');
  files.delete('stack.xml');
  return {
    width,
    height,
    xres: Number(image.getAttribute('xres')) || 72,
    yres: Number(image.getAttribute('yres')) || 72,
    children: root ? readChildren(root) : [],
    files,
  };
}
