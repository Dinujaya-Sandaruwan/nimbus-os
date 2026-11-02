/**
 * Photoshop files: 8-bit RGB and greyscale, with layers, groups and masks.
 *
 * Reading keeps layer pixels, names, opacity, blend modes, visibility,
 * clipping, groups and masks. Photoshop's editable extras have no mapping
 * here: type and smart objects come in as the pixels Photoshop stored, and
 * adjustment and fill layers, which store none, are dropped and counted.
 *
 * Writing bakes what Photoshop couldn't read back from us: type and shapes
 * become pixels and layer styles are drawn into them. Adjustment layers
 * can't be written as layers, but the file's merged picture still shows them.
 */
import type { BlendMode } from '../engine/blend';
import { renderDocument, renderLayer } from '../engine/composite';
import {
  allLayers,
  createGroup,
  createPixelLayer,
  opaqueBounds,
  type Doc,
  type Layer,
  type LayerMask,
} from '../engine/document';
import { createPixels, cropPixels, type Pixels, type Rect } from '../engine/pixels';

export const PSD_MIME = 'image/vnd.adobe.photoshop';

const BLEND_KEYS: Record<BlendMode, string> = {
  normal: 'norm',
  dissolve: 'diss',
  darken: 'dark',
  multiply: 'mul ',
  'color-burn': 'idiv',
  'linear-burn': 'lbrn',
  'darker-color': 'dkCl',
  lighten: 'lite',
  screen: 'scrn',
  'color-dodge': 'div ',
  'linear-dodge': 'lddg',
  'lighter-color': 'lgCl',
  overlay: 'over',
  'soft-light': 'sLit',
  'hard-light': 'hLit',
  'vivid-light': 'vLit',
  'linear-light': 'lLit',
  'pin-light': 'pLit',
  'hard-mix': 'hMix',
  difference: 'diff',
  exclusion: 'smud',
  subtract: 'fsub',
  divide: 'fdiv',
  hue: 'hue ',
  saturation: 'sat ',
  color: 'colr',
  luminosity: 'lum ',
};

const blendForKey = (key: string): BlendMode =>
  (Object.keys(BLEND_KEYS) as BlendMode[]).find((mode) => BLEND_KEYS[mode] === key) ?? 'normal';

// Reading

class Reader {
  private readonly view: DataView;
  private readonly text = new TextDecoder('latin1');
  offset = 0;

  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  u8(): number {
    return this.view.getUint8(this.offset++);
  }
  u16(): number {
    this.offset += 2;
    return this.view.getUint16(this.offset - 2);
  }
  i16(): number {
    this.offset += 2;
    return this.view.getInt16(this.offset - 2);
  }
  u32(): number {
    this.offset += 4;
    return this.view.getUint32(this.offset - 4);
  }
  i32(): number {
    this.offset += 4;
    return this.view.getInt32(this.offset - 4);
  }
  /** Skips a block that starts with its own length. */
  skipSection(): void {
    const length = this.u32();
    this.offset += length;
  }
  ascii(length: number): string {
    this.offset += length;
    return this.text.decode(this.bytes.subarray(this.offset - length, this.offset));
  }
}

/** Unpacks one PackBits row into `out`, one value every `step` bytes. */
function unpackRow(
  bytes: Uint8Array,
  start: number,
  end: number,
  out: Uint8Array | Uint8ClampedArray,
  at: number,
  step: number,
  count: number,
): void {
  let from = start;
  let to = at;
  let left = count;
  while (from < end && left > 0) {
    const head = bytes[from++] ?? 0;
    if (head < 128) {
      const run = Math.min(head + 1, left);
      for (let i = 0; i < run; i++) {
        out[to] = bytes[from + i] ?? 0;
        to += step;
      }
      from += head + 1;
      left -= run;
    } else if (head > 128) {
      const run = Math.min(257 - head, left);
      const value = bytes[from++] ?? 0;
      for (let i = 0; i < run; i++) {
        out[to] = value;
        to += step;
      }
      left -= run;
    }
  }
}

/** Reads one channel of a layer: its own compression, then its rows. */
function readChannel(
  bytes: Uint8Array,
  start: number,
  end: number,
  out: Uint8Array | Uint8ClampedArray,
  at: number,
  step: number,
  width: number,
  height: number,
): void {
  const compression = ((bytes[start] ?? 0) << 8) | (bytes[start + 1] ?? 0);
  const body = start + 2;
  if (compression === 0) {
    const stop = Math.min(width * height, end - body);
    for (let i = 0; i < stop; i++) out[at + i * step] = bytes[body + i] ?? 0;
  } else if (compression === 1) {
    let row = body + height * 2;
    for (let y = 0; y < height; y++) {
      const size = ((bytes[body + y * 2] ?? 0) << 8) | (bytes[body + y * 2 + 1] ?? 0);
      unpackRow(bytes, row, Math.min(row + size, end), out, at + y * width * step, step, width);
      row += size;
    }
  } else {
    throw new Error('This PSD uses a compression Studio can’t read.');
  }
}

interface LayerRecord {
  rect: Rect;
  channels: { id: number; length: number }[];
  blend: string;
  opacity: number;
  clipped: boolean;
  hidden: boolean;
  transparencyLocked: boolean;
  name: string;
  /** Group marker: 1 or 2 opens a folder (2 closed), 3 ends one. */
  section: number;
  sectionBlend: string | null;
  fillOpacity: number;
  /** Stores no pixels of its own, like an adjustment or fill layer. */
  adjustment: boolean;
  mask: { rect: Rect; outside: number; disabled: boolean } | null;
}

const ADJUSTMENT_KEYS = new Set(
  // prettier-ignore
  ['levl', 'curv', 'brit', 'CgEd', 'hue2', 'hue ', 'blnc', 'vibA', 'expA', 'blwh', 'phfl', 'mixr',
   'clrL', 'nvrt', 'post', 'thrs', 'grdm', 'selc', 'SoCo', 'GdFl', 'PtFl'],
);

const readRect = (reader: Reader): Rect => {
  const top = reader.i32();
  const left = reader.i32();
  const bottom = reader.i32();
  const right = reader.i32();
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
};

function readRecord(reader: Reader): LayerRecord {
  const rect = readRect(reader);
  const channelCount = reader.u16();
  const channels = Array.from({ length: channelCount }, () => ({
    id: reader.i16(),
    length: reader.u32(),
  }));
  reader.ascii(4);
  const blend = reader.ascii(4);
  const opacity = reader.u8() / 255;
  const clipped = reader.u8() !== 0;
  const flags = reader.u8();
  reader.u8();
  const extra = reader.u32();
  const end = reader.offset + extra;

  const record: LayerRecord = {
    rect,
    channels,
    blend,
    opacity,
    clipped,
    hidden: (flags & 2) !== 0,
    transparencyLocked: (flags & 1) !== 0,
    name: '',
    section: 0,
    sectionBlend: null,
    fillOpacity: 1,
    adjustment: false,
    mask: null,
  };

  const maskSize = reader.u32();
  const maskEnd = reader.offset + maskSize;
  if (maskSize >= 18) {
    const maskRect = readRect(reader);
    const outside = reader.u8();
    const maskFlags = reader.u8();
    record.mask = { rect: maskRect, outside, disabled: (maskFlags & 2) !== 0 };
  }
  reader.offset = maskEnd;
  reader.skipSection(); // Blending ranges.

  const nameLength = reader.u8();
  record.name = reader.ascii(nameLength);
  reader.offset += 3 - (nameLength % 4);

  while (reader.offset + 12 <= end) {
    const signature = reader.ascii(4);
    if (signature !== '8BIM' && signature !== '8B64') break;
    const key = reader.ascii(4);
    const size = reader.u32();
    const next = reader.offset + size + (size % 2);
    if (key === 'luni') {
      const count = reader.u32();
      let name = '';
      for (let i = 0; i < count; i++) name += String.fromCharCode(reader.u16());
      record.name = name.replace(/\0+$/, '');
    } else if (key === 'lsct' || key === 'lsdk') {
      record.section = reader.u32();
      if (size >= 12) {
        reader.ascii(4);
        record.sectionBlend = reader.ascii(4);
      }
    } else if (key === 'iOpa') {
      record.fillOpacity = reader.u8() / 255;
    } else if (ADJUSTMENT_KEYS.has(key)) {
      record.adjustment = true;
    }
    reader.offset = next;
  }
  reader.offset = end;
  return record;
}

export interface ReadPsd {
  doc: Doc;
  /** Adjustment and fill layers that couldn't come across. */
  dropped: number;
}

export function readPsdFile(bytes: Uint8Array): ReadPsd {
  const reader = new Reader(bytes);
  if (bytes.length < 26 || reader.ascii(4) !== '8BPS') throw new Error('This isn’t a PSD file.');
  if (reader.u16() !== 1) throw new Error('Large-document PSB files aren’t supported.');
  reader.offset += 6;
  const channelCount = reader.u16();
  const height = reader.u32();
  const width = reader.u32();
  const depth = reader.u16();
  const mode = reader.u16();
  if (depth !== 8 || (mode !== 3 && mode !== 1)) {
    throw new Error('Studio opens 8-bit RGB and greyscale PSD files only.');
  }
  const grey = mode === 1;

  reader.skipSection(); // Colour mode data.
  let resolution = 72;
  const resourcesLength = reader.u32();
  const resourcesEnd = reader.offset + resourcesLength;
  while (reader.offset + 12 <= resourcesEnd) {
    if (reader.ascii(4) !== '8BIM') break;
    const id = reader.u16();
    const nameLength = reader.u8();
    reader.offset += nameLength + (nameLength % 2 === 0 ? 1 : 0);
    const size = reader.u32();
    const next = reader.offset + size + (size % 2);
    if (id === 0x03ed && size >= 16) {
      resolution = Math.round(reader.u32() / 65536) || 72;
    }
    reader.offset = next;
  }
  reader.offset = resourcesEnd;

  const layerMaskLength = reader.u32();
  const layerMaskEnd = reader.offset + layerMaskLength;
  let records: LayerRecord[] = [];
  let starts: number[][] = [];
  let mergedHasAlpha = false;
  if (layerMaskLength >= 4) {
    const layerInfoLength = reader.u32();
    const layerInfoEnd = reader.offset + layerInfoLength + (layerInfoLength % 2);
    if (layerInfoLength >= 2) {
      const count = reader.i16();
      mergedHasAlpha = count < 0;
      records = Array.from({ length: Math.abs(count) }, () => readRecord(reader));
      let at = reader.offset;
      starts = records.map((record) =>
        record.channels.map((channel) => {
          const start = at;
          at += channel.length;
          return start;
        }),
      );
    }
    reader.offset = layerInfoEnd;
  }
  reader.offset = layerMaskEnd;

  const buildLayer = (record: LayerRecord, index: number): Layer => {
    const { rect } = record;
    const pixels = createPixels(rect.width, rect.height);
    const data = pixels.data;
    if (rect.width && rect.height) {
      const hasAlpha = record.channels.some((channel) => channel.id === -1);
      record.channels.forEach((channel, c) => {
        const start = starts[index]?.[c] ?? 0;
        const end = start + channel.length;
        if (channel.id === 0 || channel.id === 1 || channel.id === 2) {
          readChannel(bytes, start, end, data, channel.id, 4, rect.width, rect.height);
        } else if (channel.id === -1) {
          readChannel(bytes, start, end, data, 3, 4, rect.width, rect.height);
        }
      });
      if (grey) {
        for (let i = 0; i < data.length; i += 4) data[i + 1] = data[i + 2] = data[i] ?? 0;
      }
      if (!hasAlpha) for (let i = 3; i < data.length; i += 4) data[i] = 255;
    }
    const layer = createPixelLayer(record.name || 'Layer', pixels, rect.x, rect.y);
    return decorate(layer, record, index);
  };

  /** Everything a leaf and a folder have in common. */
  const decorate = <T extends Layer>(layer: T, record: LayerRecord, index: number): T => {
    let mask: LayerMask | null = null;
    const maskChannel = record.channels.findIndex((channel) => channel.id === -2);
    if (record.mask && maskChannel >= 0) {
      const { rect } = record.mask;
      const data = new Uint8Array(rect.width * rect.height);
      const start = starts[index]?.[maskChannel] ?? 0;
      const length = record.channels[maskChannel]?.length ?? 0;
      if (data.length)
        readChannel(bytes, start, start + length, data, 0, 1, rect.width, rect.height);
      mask = {
        mask: { width: rect.width, height: rect.height, data },
        x: rect.x,
        y: rect.y,
        outside: record.mask.outside >= 128 ? 255 : 0,
        enabled: !record.mask.disabled,
        linked: true,
        density: 1,
        feather: 0,
      };
    }
    return {
      ...layer,
      visible: !record.hidden,
      opacity: record.opacity,
      fillOpacity: record.fillOpacity,
      clipped: record.clipped,
      locks: { ...layer.locks, transparency: record.transparencyLocked },
      mask,
    };
  };

  // Records run bottom to top: a folder's end marker, its children, then the folder.
  let dropped = 0;
  const root: Layer[] = [];
  const stack: Layer[][] = [root];
  records.forEach((record, index) => {
    const here = stack[stack.length - 1] ?? root;
    if (record.section === 3) {
      stack.push([]);
    } else if (record.section === 1 || record.section === 2) {
      const children = stack.length > 1 ? (stack.pop() ?? []) : [];
      const blend = record.sectionBlend ?? record.blend;
      const group = decorate(
        {
          ...createGroup(record.name || 'Group', children),
          passThrough: blend === 'pass',
          blendMode: blendForKey(blend),
          expanded: record.section === 1,
        },
        record,
        index,
      );
      (stack[stack.length - 1] ?? root).push(group);
    } else if (record.adjustment) {
      dropped++;
    } else {
      here.push({ ...buildLayer(record, index), blendMode: blendForKey(record.blend) });
    }
  });
  // A file that never closed its folders still shows what they held.
  while (stack.length > 1) root.push(...(stack.pop() ?? []));

  if (!root.length)
    root.push(readMerged(reader, width, height, channelCount, grey, mergedHasAlpha));
  const top = root[root.length - 1];
  return {
    doc: {
      width,
      height,
      resolution,
      layers: root,
      activeId: top?.id ?? null,
      selection: null,
      guides: [],
    },
    dropped,
  };
}

/** The flattened picture at the end of the file, for files without layers. */
function readMerged(
  reader: Reader,
  width: number,
  height: number,
  channels: number,
  grey: boolean,
  hasAlpha: boolean,
): Layer {
  const { bytes } = reader;
  const pixels = createPixels(width, height);
  const data = pixels.data;
  const compression = reader.u16();
  const colours = grey ? 1 : 3;
  const keep = Math.min(channels, colours + (hasAlpha ? 1 : 0));
  const target = (c: number) => (c < colours ? c : 3);
  if (compression === 0) {
    let at = reader.offset;
    for (let c = 0; c < keep; c++) {
      const stop = width * height;
      for (let i = 0; i < stop; i++) data[i * 4 + target(c)] = bytes[at + i] ?? 0;
      at += stop;
    }
  } else if (compression === 1) {
    const counts = reader.offset;
    let at = counts + channels * height * 2;
    for (let c = 0; c < channels; c++) {
      for (let y = 0; y < height; y++) {
        const entry = counts + (c * height + y) * 2;
        const size = ((bytes[entry] ?? 0) << 8) | (bytes[entry + 1] ?? 0);
        if (c < keep) unpackRow(bytes, at, at + size, data, y * width * 4 + target(c), 4, width);
        at += size;
      }
    }
  } else {
    throw new Error('This PSD uses a compression Studio can’t read.');
  }
  if (grey) for (let i = 0; i < data.length; i += 4) data[i + 1] = data[i + 2] = data[i] ?? 0;
  if (keep <= colours) for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return createPixelLayer('Background', pixels);
}

// Writing

class Writer {
  private buffer = new Uint8Array(1 << 20);
  private view = new DataView(this.buffer.buffer);
  offset = 0;

  reserve(extra: number): void {
    if (this.offset + extra <= this.buffer.length) return;
    let size = this.buffer.length;
    while (size < this.offset + extra) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buffer.subarray(0, this.offset));
    this.buffer = next;
    this.view = new DataView(next.buffer);
  }
  u8(value: number): void {
    this.reserve(1);
    this.view.setUint8(this.offset++, value);
  }
  u16(value: number): void {
    this.reserve(2);
    this.view.setUint16(this.offset, value);
    this.offset += 2;
  }
  i16(value: number): void {
    this.reserve(2);
    this.view.setInt16(this.offset, value);
    this.offset += 2;
  }
  u32(value: number): void {
    this.reserve(4);
    this.view.setUint32(this.offset, value);
    this.offset += 4;
  }
  i32(value: number): void {
    this.reserve(4);
    this.view.setInt32(this.offset, value);
    this.offset += 4;
  }
  ascii(text: string): void {
    this.reserve(text.length);
    for (let i = 0; i < text.length; i++) this.buffer[this.offset++] = text.charCodeAt(i) & 255;
  }
  bytes(data: Uint8Array): void {
    this.reserve(data.length);
    this.buffer.set(data, this.offset);
    this.offset += data.length;
  }
  zeros(count: number): void {
    this.reserve(count);
    this.buffer.fill(0, this.offset, this.offset + count);
    this.offset += count;
  }
  /** Fills in a length written earlier as a placeholder. */
  patchU32(at: number, value: number): void {
    this.view.setUint32(at, value);
  }
  patchU16(at: number, value: number): void {
    this.view.setUint16(at, value);
  }
  done(): Uint8Array<ArrayBuffer> {
    return this.buffer.slice(0, this.offset);
  }
}

/** Packs values taken every `step` bytes into one PackBits row; returns its size. */
function packRow(
  source: Uint8Array | Uint8ClampedArray,
  at: number,
  step: number,
  count: number,
  out: Writer,
): number {
  out.reserve(count + Math.ceil(count / 128) + 2);
  const start = out.offset;
  let i = 0;
  while (i < count) {
    const value = source[at + i * step] ?? 0;
    let run = 1;
    while (i + run < count && run < 128 && source[at + (i + run) * step] === value) run++;
    if (run >= 2) {
      out.u8(257 - run);
      out.u8(value);
      i += run;
      continue;
    }
    let literal = 1;
    while (i + literal < count && literal < 128) {
      const here = source[at + (i + literal) * step];
      const repeats = i + literal + 1 < count && here === source[at + (i + literal + 1) * step];
      if (repeats) break;
      literal++;
    }
    out.u8(literal - 1);
    for (let k = 0; k < literal; k++) out.u8(source[at + (i + k) * step] ?? 0);
    i += literal;
  }
  return out.offset - start;
}

/** Writes one RLE plane: row sizes first, then the rows. */
function writePlane(
  source: Uint8Array | Uint8ClampedArray,
  at: number,
  step: number,
  width: number,
  height: number,
  out: Writer,
): void {
  const table = out.offset;
  out.zeros(height * 2);
  for (let y = 0; y < height; y++) {
    const size = packRow(source, at + y * width * step, step, width, out);
    out.patchU16(table + y * 2, size);
  }
}

/** A layer as it goes in the file: flat pixels, or a folder's marker. */
interface Written {
  name: string;
  section: 0 | 1 | 2 | 3;
  pixels: Pixels | null;
  x: number;
  y: number;
  layer: Layer | null;
  blend: string;
}

function collect(layers: Layer[], doc: Doc, out: Written[]): void {
  for (const layer of layers) {
    if (layer.kind === 'adjustment') continue;
    if (layer.kind === 'group') {
      out.push({
        name: '</Layer group>',
        section: 3,
        pixels: null,
        x: 0,
        y: 0,
        layer: null,
        blend: 'norm',
      });
      collect(layer.children, doc, out);
      out.push({
        name: layer.name,
        section: layer.expanded ? 1 : 2,
        pixels: null,
        x: 0,
        y: 0,
        layer,
        blend: layer.passThrough ? 'pass' : BLEND_KEYS[layer.blendMode],
      });
      continue;
    }
    const baked = bake(layer, doc);
    out.push({ ...baked, name: layer.name, section: 0, layer, blend: BLEND_KEYS[layer.blendMode] });
  }
}

/** The pixels to store: the layer's own, or drawn when it has no plain pixels of its own. */
function bake(layer: Layer, doc: Doc): { pixels: Pixels; x: number; y: number } {
  const hasStyle = Object.values(layer.effects).some(Boolean);
  if (layer.kind !== 'pixel' && layer.kind !== 'text' && layer.kind !== 'shape') {
    return drawn(layer, doc);
  }
  if (hasStyle) return drawn(layer, doc);
  return { pixels: layer.pixels, x: layer.x, y: layer.y };
}

function drawn(layer: Layer, doc: Doc): { pixels: Pixels; x: number; y: number } {
  const full = renderLayer(doc, { ...layer, opacity: 1, blendMode: 'normal', mask: null });
  const bounds = opaqueBounds(full);
  if (!bounds) return { pixels: createPixels(0, 0), x: 0, y: 0 };
  return { pixels: cropPixels(full, bounds), x: bounds.x, y: bounds.y };
}

const padName = (name: string): string => name.replace(/[^\x20-\x7e]/g, '?').slice(0, 31);

function writeRecord(out: Writer, item: Written): { sizes: number[]; ids: number[] } {
  const { pixels, layer } = item;
  const width = pixels?.width ?? 0;
  const height = pixels?.height ?? 0;
  out.i32(item.y);
  out.i32(item.x);
  out.i32(item.y + height);
  out.i32(item.x + width);
  const mask = layer?.mask ?? null;
  const ids = item.section === 0 ? [-1, 0, 1, 2] : [];
  if (mask) ids.push(-2);
  // Folders still name channels in Photoshop's files, but empty ones are optional.
  out.u16(ids.length);
  const sizes: number[] = [];
  for (const id of ids) {
    out.i16(id);
    sizes.push(out.offset);
    out.u32(0);
  }
  out.ascii('8BIM');
  out.ascii(item.blend);
  out.u8(Math.round((layer?.opacity ?? 1) * 255));
  out.u8(layer?.clipped ? 1 : 0);
  const locked = layer?.locks.transparency ? 1 : 0;
  // Bit 3 says bit 4 means anything; bit 4 marks a folder's end marker as hidden from lists.
  out.u8(locked | (layer && !layer.visible ? 2 : 0) | 8 | (item.section === 3 ? 16 : 0));
  out.u8(0);
  const extraAt = out.offset;
  out.u32(0);
  if (mask) {
    out.u32(20);
    out.i32(mask.y);
    out.i32(mask.x);
    out.i32(mask.y + mask.mask.height);
    out.i32(mask.x + mask.mask.width);
    out.u8(mask.outside >= 128 ? 255 : 0);
    out.u8(mask.enabled ? 0 : 2);
    out.zeros(2);
  } else {
    out.u32(0);
  }
  out.u32(0); // Blending ranges.
  const short = padName(item.name);
  out.u8(short.length);
  out.ascii(short);
  out.zeros(3 - (short.length % 4));
  // The full name, since the short one is ASCII and cut at 31 characters.
  out.ascii('8BIMluni');
  const name = item.name;
  const size = 4 + name.length * 2;
  out.u32(size + (size % 2));
  out.u32(name.length);
  for (let i = 0; i < name.length; i++) out.u16(name.charCodeAt(i));
  if (item.section) {
    out.ascii('8BIMlsct');
    out.u32(12);
    out.u32(item.section);
    out.ascii('8BIM');
    out.ascii(item.blend);
  }
  if (layer && layer.fillOpacity < 1) {
    out.ascii('8BIMiOpa');
    out.u32(4);
    out.u8(Math.round(layer.fillOpacity * 255));
    out.zeros(3);
  }
  out.patchU32(extraAt, out.offset - extraAt - 4);
  return { sizes, ids };
}

/** The picture as a Photoshop file; see the top of this file for what's baked. */
export function writePsd(doc: Doc): Uint8Array<ArrayBuffer> {
  const out = new Writer();
  out.ascii('8BPS');
  out.u16(1);
  out.zeros(6);
  out.u16(4);
  out.u32(doc.height);
  out.u32(doc.width);
  out.u16(8);
  out.u16(3);
  out.u32(0);

  // Resolution, as pixels per inch.
  out.u32(28);
  out.ascii('8BIM');
  out.u16(0x03ed);
  out.zeros(2);
  out.u32(16);
  for (let i = 0; i < 2; i++) {
    out.u32(Math.round(doc.resolution * 65536));
    out.u16(1);
    out.u16(1);
  }

  const items: Written[] = [];
  collect(doc.layers, doc, items);

  const layerMaskAt = out.offset;
  out.u32(0);
  const layerInfoAt = out.offset;
  out.u32(0);
  // Negative: the merged picture's fourth channel is transparency.
  out.i16(-items.length);
  const slots = items.map((item) => writeRecord(out, item));
  items.forEach((item, index) => {
    const slot = slots[index];
    if (!slot) return;
    slot.ids.forEach((id, c) => {
      const start = out.offset;
      out.u16(1);
      if (id === -2) {
        const mask = item.layer?.mask?.mask;
        if (mask) writePlane(mask.data, 0, 1, mask.width, mask.height, out);
      } else if (item.pixels) {
        const plane = id === -1 ? 3 : id;
        writePlane(item.pixels.data, plane, 4, item.pixels.width, item.pixels.height, out);
      }
      out.patchU32(slot.sizes[c] ?? 0, out.offset - start);
    });
  });
  if ((out.offset - layerInfoAt - 4) % 2) out.u8(0);
  out.patchU32(layerInfoAt, out.offset - layerInfoAt - 4);
  out.u32(0); // Global layer mask.
  out.patchU32(layerMaskAt, out.offset - layerMaskAt - 4);

  const merged = renderDocument(doc);
  out.u16(1);
  const table = out.offset;
  out.zeros(4 * doc.height * 2);
  for (let c = 0; c < 4; c++) {
    for (let y = 0; y < doc.height; y++) {
      const size = packRow(merged.data, y * doc.width * 4 + c, 4, doc.width, out);
      out.patchU16(table + (c * doc.height + y) * 2, size);
    }
  }
  return out.done();
}

/** How many layers a save to PSD can't keep as layers. */
export const unwrittenInPsd = (doc: Doc): number =>
  allLayers(doc.layers).filter((layer) => layer.kind === 'adjustment').length;
