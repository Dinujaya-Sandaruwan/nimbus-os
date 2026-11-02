/**
 * What lets undo keep fifty brush strokes on a 12-megapixel layer. A step
 * that changed part of a buffer keeps only that part of the buffer before
 * and after it; the older buffer is then "hollowed": its array is dropped
 * and rebuilt from its neighbour when undo comes back to it. Only history
 * hollows and fills buffers (see history.ts).
 */
import type { Rect } from './pixels';

/** A pixel buffer or a mask: any number of 8-bit channels a pixel. */
export interface Surface {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}

export interface PixelPatch {
  older: Surface;
  newer: Surface;
  rect: Rect;
  channels: number;
  /** The rect's rows in each buffer. */
  olderData: Uint8Array;
  newerData: Uint8Array;
}

/** Buffers smaller than this aren't worth the bookkeeping. */
const MIN_BYTES = 1024 * 1024;

/** The patch has to save at least half of the buffer. */
const MAX_FRACTION = 0.25;

const channelsOf = (surface: Surface): number =>
  surface.data.length / (surface.width * surface.height);

export const isHollow = (surface: Surface): boolean =>
  surface.data.length === 0 && surface.width * surface.height > 0;

export function hollow(surface: Surface): void {
  surface.data = surface.data.slice(0, 0);
}

type Words = Uint32Array | Uint8Array | Uint8ClampedArray;

/** Compares whole pixels at once when they are four bytes. */
function words(surface: Surface, channels: number): Words {
  const { data } = surface;
  if (channels === 4 && data.byteOffset % 4 === 0) {
    return new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  }
  return data;
}

/** The bounds of what differs between two same-sized buffers, or null. */
export function differingRect(a: Surface, b: Surface): Rect | null {
  const channels = channelsOf(a);
  const pa = words(a, channels);
  const pb = words(b, channels);
  // Bytes per comparison, in pixels: a word view is one per pixel.
  const stride = pa instanceof Uint32Array ? 1 : channels;
  const { width } = a;
  const rowWidth = width * stride;
  let top = -1;
  for (let i = 0; i < pa.length; i++) {
    if (pa[i] !== pb[i]) {
      top = Math.floor(i / rowWidth);
      break;
    }
  }
  if (top < 0) return null;
  let bottom = top;
  for (let i = pa.length - 1; i >= 0; i--) {
    if (pa[i] !== pb[i]) {
      bottom = Math.floor(i / rowWidth);
      break;
    }
  }
  let left = rowWidth;
  let right = -1;
  for (let y = top; y <= bottom; y++) {
    const row = y * rowWidth;
    for (let x = 0; x < left; x++) {
      if (pa[row + x] !== pb[row + x]) {
        left = x;
        break;
      }
    }
    for (let x = rowWidth - 1; x > right; x--) {
      if (pa[row + x] !== pb[row + x]) {
        right = x;
        break;
      }
    }
  }
  const x0 = Math.floor(left / stride);
  const x1 = Math.floor(right / stride) + 1;
  return { x: x0, y: top, width: x1 - x0, height: bottom - top + 1 };
}

function readRect(surface: Surface, rect: Rect, channels: number): Uint8Array {
  const out = new Uint8Array(rect.width * rect.height * channels);
  const rowBytes = rect.width * channels;
  for (let y = 0; y < rect.height; y++) {
    const from = ((y + rect.y) * surface.width + rect.x) * channels;
    out.set(surface.data.subarray(from, from + rowBytes), y * rowBytes);
  }
  return out;
}

function writeRect(surface: Surface, rect: Rect, channels: number, data: Uint8Array): void {
  const rowBytes = rect.width * channels;
  for (let y = 0; y < rect.height; y++) {
    const to = ((y + rect.y) * surface.width + rect.x) * channels;
    surface.data.set(data.subarray(y * rowBytes, (y + 1) * rowBytes), to);
  }
}

const known = new WeakMap<Surface, WeakMap<Surface, Rect>>();

/** How two buffers linked by a patch differ, when a patch knows that. */
export function knownChange(a: Surface, b: Surface): Rect | null {
  return known.get(a)?.get(b) ?? null;
}

const EMPTY: Rect = { x: 0, y: 0, width: 0, height: 0 };

/**
 * The patch between two buffers of a step, or null when it wouldn't save
 * anything (small buffers, or most of the buffer changed).
 */
export function makePatch(older: Surface, newer: Surface): PixelPatch | null {
  if (older.width !== newer.width || older.height !== newer.height) return null;
  if (older.data.length !== newer.data.length || older.data.length < MIN_BYTES) return null;
  const rect = differingRect(older, newer) ?? EMPTY;
  if (rect.width * rect.height > older.width * older.height * MAX_FRACTION) return null;
  const channels = channelsOf(older);
  for (const [a, b] of [
    [older, newer],
    [newer, older],
  ] as const) {
    let links = known.get(a);
    if (!links) known.set(a, (links = new WeakMap()));
    links.set(b, rect);
  }
  return {
    older,
    newer,
    rect,
    channels,
    olderData: readRect(older, rect, channels),
    newerData: readRect(newer, rect, channels),
  };
}

/**
 * Makes `to` whole from `from`, which it differs from by `data`. A buffer
 * with `takeable` set was made by the current walk and nothing else can be
 * reading it, so it can be handed on instead of copied.
 */
export function fill(
  to: Surface,
  from: Surface,
  patch: PixelPatch,
  data: Uint8Array,
  takeable: boolean,
): void {
  if (takeable) {
    to.data = from.data;
    from.data = from.data.slice(0, 0);
  } else {
    to.data = from.data.slice();
  }
  writeRect(to, patch.rect, patch.channels, data);
}

export const patchBytes = (patch: PixelPatch): number =>
  patch.olderData.byteLength + patch.newerData.byteLength;
