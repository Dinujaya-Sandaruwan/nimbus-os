/**
 * Decodes XPM images, the C-source picture format older X programs (xterm
 * among them) still install their icons in.
 */

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, row by row. */
  data: Uint8ClampedArray;
}

const NAMED: Record<string, string> = {
  black: '000000',
  white: 'ffffff',
  red: 'ff0000',
  green: '00ff00',
  blue: '0000ff',
  yellow: 'ffff00',
  cyan: '00ffff',
  magenta: 'ff00ff',
  gray: 'bebebe',
  grey: 'bebebe',
  orange: 'ffa500',
  navy: '000080',
  brown: 'a52a2a',
};

/** An X colour as RGBA, or null for "None" (transparent). */
function parseColor(value: string): [number, number, number, number] | null {
  const color = value.trim().toLowerCase();
  if (color === 'none') return null;
  const hex = /^#([0-9a-f]+)$/.exec(color)?.[1];
  if (hex && hex.length % 3 === 0) {
    // #rgb, #rrggbb and #rrrrggggbbbb: keep each channel's top byte.
    const size = hex.length / 3;
    const channel = (index: number) => {
      const digits = hex.slice(index * size, index * size + size).padEnd(2, hex[index * size]);
      return parseInt(digits.slice(0, 2), 16);
    };
    return [channel(0), channel(1), channel(2), 255];
  }
  const level = /^gr[ae]y(\d{1,3})$/.exec(color)?.[1];
  if (level !== undefined) {
    const value8 = Math.round((Math.min(100, Number(level)) / 100) * 255);
    return [value8, value8, value8, 255];
  }
  const named = NAMED[color.replace(/\s+/g, '')] ?? '808080';
  return [
    parseInt(named.slice(0, 2), 16),
    parseInt(named.slice(2, 4), 16),
    parseInt(named.slice(4, 6), 16),
    255,
  ];
}

export function decodeXpm(source: string): Pixels | null {
  const strings = [...source.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1] ?? '');
  const [width = 0, height = 0, count = 0, perPixel = 0] = (strings[0] ?? '')
    .trim()
    .split(/\s+/)
    .map(Number);
  if (!width || !height || !count || !perPixel || strings.length < 1 + count + height) return null;

  const colors = new Map<string, [number, number, number, number] | null>();
  for (let i = 1; i <= count; i++) {
    const line = strings[i] ?? '';
    const key = line.slice(0, perPixel);
    // "<chars> c <colour>", sometimes with other visuals ("m", "g") too.
    const words = line.slice(perPixel).trim().split(/\s+/);
    const at = words.indexOf('c');
    colors.set(key, parseColor((at >= 0 ? words[at + 1] : words.at(-1)) ?? 'None'));
  }

  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = strings[1 + count + y] ?? '';
    for (let x = 0; x < width; x++) {
      const color = colors.get(row.slice(x * perPixel, (x + 1) * perPixel));
      if (color) data.set(color, (y * width + x) * 4);
    }
  }
  return { width, height, data };
}
