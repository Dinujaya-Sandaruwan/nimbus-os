/**
 * Look LUTs: colour lookup tables from Adobe/Resolve `.cube` files, as
 * Lumetri's Creative Look applies them. A look is kept in the clip's
 * Lumetri settings, not linked to its file, so projects carry their looks
 * with them: at most 33 levels a side, 16 bits a value, in base64.
 */

/** A 3D lookup table: `size`³ RGB outputs, red changing fastest, then green, then blue. */
export interface Lut {
  name: string;
  size: number;
  data: Float32Array;
}

/** The most levels a side a look is kept at; bigger ones are resampled. */
export const MAX_SIZE = 33;

const FORMAT = 'cube1';

/** Reads a `.cube` file, 3D or 1D (made 3D). Throws with a reason if it can't. */
export function parseCube(text: string, fallbackName = 'Look'): Lut {
  let name = fallbackName;
  let size3 = 0;
  let size1 = 0;
  let min = [0, 0, 0];
  let max = [1, 1, 1];
  const values: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [word = '', ...rest] = line.split(/\s+/);
    if (/^[-+.\d]/.test(word)) {
      const rgb = [word, ...rest].slice(0, 3).map(Number);
      if (rgb.length < 3 || rgb.some((v) => !Number.isFinite(v)))
        throw new Error(`“${line}” isn’t a colour.`);
      values.push(...rgb);
    } else if (word === 'TITLE') {
      name = line.slice(5).trim().replace(/^"|"$/g, '') || name;
    } else if (word === 'LUT_3D_SIZE') {
      size3 = Number(rest[0]);
    } else if (word === 'LUT_1D_SIZE') {
      size1 = Number(rest[0]);
    } else if (word === 'DOMAIN_MIN') {
      min = rest.slice(0, 3).map(Number);
    } else if (word === 'DOMAIN_MAX') {
      max = rest.slice(0, 3).map(Number);
    }
    // Other keywords (LUT_3D_INPUT_RANGE and the like) don't change the colours.
  }
  const size = size3 || size1;
  if (!Number.isInteger(size) || size < 2 || size > 256)
    throw new Error('It has no LUT_3D_SIZE or LUT_1D_SIZE between 2 and 256.');
  const expected = (size3 ? size ** 3 : size) * 3;
  if (values.length !== expected)
    throw new Error(`It has ${String(values.length / 3)} colours, not ${String(expected / 3)}.`);
  const lut = size3
    ? { name, size, data: Float32Array.from(values) }
    : fromOneD(name, Float32Array.from(values), size);
  return rescaleDomain(lut, min, max);
}

/** A 1D LUT as a 3D one: each channel through its own curve. */
function fromOneD(name: string, curves: Float32Array, levels: number): Lut {
  const size = Math.min(levels, MAX_SIZE);
  const through = (channel: number, x: number) => {
    const at = x * (levels - 1);
    const i = Math.min(levels - 2, Math.floor(at));
    const f = at - i;
    return (curves[i * 3 + channel] ?? 0) * (1 - f) + (curves[(i + 1) * 3 + channel] ?? 0) * f;
  };
  const data = new Float32Array(size ** 3 * 3);
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        const at = ((b * size + g) * size + r) * 3;
        data[at] = through(0, r / (size - 1));
        data[at + 1] = through(1, g / (size - 1));
        data[at + 2] = through(2, b / (size - 1));
      }
  return { name, size, data };
}

/** The LUT's output for an input colour, blended between its nearest entries. */
export function sampleLut(lut: Lut, r: number, g: number, b: number): [number, number, number] {
  const { size, data } = lut;
  const pos = [r, g, b].map((v) => Math.min(1, Math.max(0, v)) * (size - 1));
  const lo = pos.map((p) => Math.min(size - 2, Math.floor(p)));
  const f = pos.map((p, i) => p - (lo[i] ?? 0));
  const out: [number, number, number] = [0, 0, 0];
  for (let corner = 0; corner < 8; corner++) {
    const d = [corner & 1, (corner >> 1) & 1, (corner >> 2) & 1];
    let weight = 1;
    for (let i = 0; i < 3; i++) weight *= d[i] ? (f[i] ?? 0) : 1 - (f[i] ?? 0);
    if (weight === 0) continue;
    const [ri = 0, gi = 0, bi = 0] = lo.map((l, i) => l + (d[i] ?? 0));
    const at = ((bi * size + gi) * size + ri) * 3;
    for (let c = 0; c < 3; c++) out[c] = (out[c] ?? 0) + (data[at + c] ?? 0) * weight;
  }
  return out;
}

/** A LUT made by running each colour of a `size` grid through `grade`. */
export function lutFrom(
  name: string,
  size: number,
  grade: (r: number, g: number, b: number) => readonly [number, number, number],
): Lut {
  const data = new Float32Array(size ** 3 * 3);
  const step = 1 / (size - 1);
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++)
        data.set(grade(r * step, g * step, b * step), ((b * size + g) * size + r) * 3);
  return { name, size, data };
}

/** Inputs outside 0–1 (DOMAIN_MIN/MAX) mapped back onto 0–1, as the shader looks them up. */
function rescaleDomain(lut: Lut, min: number[], max: number[]): Lut {
  const plain = [0, 1, 2].every((i) => min[i] === 0 && max[i] === 1);
  if (plain && lut.size <= MAX_SIZE) return lut;
  const span = [0, 1, 2].map((i) => (max[i] ?? 1) - (min[i] ?? 0) || 1);
  const size = Math.min(lut.size, MAX_SIZE);
  return lutFrom(lut.name, size, (r, g, b) =>
    sampleLut(
      lut,
      (r - (min[0] ?? 0)) / (span[0] ?? 1),
      (g - (min[1] ?? 0)) / (span[1] ?? 1),
      (b - (min[2] ?? 0)) / (span[2] ?? 1),
    ),
  );
}

/** The look as it's kept in a clip's settings. */
export function encodeLut(lut: Lut): string {
  const words = new Uint16Array(lut.data.length);
  lut.data.forEach((v, i) => {
    words[i] = Math.round(Math.min(1, Math.max(0, v)) * 65535);
  });
  const bytes = new Uint8Array(words.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `${FORMAT};${String(lut.size)};${encodeURIComponent(lut.name)};${btoa(binary)}`;
}

/** Just the name of a kept look, without unpacking it. */
export function lutName(encoded: string): string {
  const [format, , name] = encoded.split(';', 3);
  return format === FORMAT && name !== undefined ? decodeURIComponent(name) : '';
}

/** A kept look unpacked, or null if it isn't one. */
export function decodeLut(encoded: string): Lut | null {
  const [format, sizeText, name, base64] = encoded.split(';');
  const size = Number(sizeText);
  if (format !== FORMAT || !name || !base64 || !Number.isInteger(size) || size < 2) return null;
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (bytes.length !== size ** 3 * 3 * 2) return null;
    const words = new Uint16Array(bytes.buffer);
    return {
      name: decodeURIComponent(name),
      size,
      data: Float32Array.from(words, (w) => w / 65535),
    };
  } catch {
    return null;
  }
}

const tables = new Map<string, { data: Float32Array; size: number }>();

/**
 * A kept look laid out for the shader: `size` slices of blue side by
 * side, each `size` × `size` of red across and green down, RGBA floats.
 * The same look gives back the same array, so its texture is reused.
 */
export function lutTable(encoded: string): { data: Float32Array; size: number } | null {
  const found = tables.get(encoded);
  if (found) return found;
  const lut = decodeLut(encoded);
  if (!lut) return null;
  const { size } = lut;
  const data = new Float32Array(size ** 3 * 4);
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        const from = ((b * size + g) * size + r) * 3;
        const to = (g * size * size + b * size + r) * 4;
        data[to] = lut.data[from] ?? 0;
        data[to + 1] = lut.data[from + 1] ?? 0;
        data[to + 2] = lut.data[from + 2] ?? 0;
        data[to + 3] = 1;
      }
  if (tables.size >= 4) tables.clear();
  const table = { data, size };
  tables.set(encoded, table);
  return table;
}
