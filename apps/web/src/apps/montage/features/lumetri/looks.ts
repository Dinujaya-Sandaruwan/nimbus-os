/**
 * The looks Lumetri's Creative section offers before any .cube file is
 * browsed for: film-style grades baked into LUTs the same way a
 * colourist's own would be, so both are applied alike.
 */
import { encodeLut, lutFrom } from '../../shared/effects/video/cube';

type Rgb = readonly [number, number, number];

const SIZE = 17;

const luma = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const clampRgb = ([r, g, b]: Rgb): Rgb => [clamp(r), clamp(g), clamp(b)];
const saturate = (c: Rgb, amount: number): Rgb => {
  const l = luma(c);
  return [l + (c[0] - l) * amount, l + (c[1] - l) * amount, l + (c[2] - l) * amount];
};
/** A gentle S-curve about mid-grey, stronger as `amount` grows. */
const contrast = (c: Rgb, amount: number): Rgb =>
  c.map((v) => {
    const s = v * v * (3 - 2 * v);
    return v + (s - v) * amount;
  }) as unknown as Rgb;

const GRADES: readonly { name: string; grade: (c: Rgb) => Rgb }[] = [
  {
    name: 'Warm Film',
    grade: (c) => contrast([c[0] * 1.06 + 0.02, c[1] * 1.01 + 0.01, c[2] * 0.88], 0.3),
  },
  {
    name: 'Cool Blue',
    grade: (c) => contrast([c[0] * 0.9, c[1] * 0.98 + 0.01, c[2] * 1.06 + 0.03], 0.2),
  },
  {
    name: 'Teal & Orange',
    grade: (c) => {
      const l = luma(c);
      // Shadows toward teal, highlights and skin toward orange.
      const low = (1 - l) * (1 - l);
      const high = l * l;
      return contrast(
        saturate(
          [
            c[0] - 0.08 * low + 0.07 * high,
            c[1] + 0.02 * low + 0.01 * high,
            c[2] + 0.07 * low - 0.08 * high,
          ],
          1.1,
        ),
        0.25,
      );
    },
  },
  {
    name: 'Bleach Bypass',
    grade: (c) => contrast(saturate(c, 0.45), 0.7),
  },
  {
    name: 'Black & White',
    grade: (c) => {
      const l = luma(c);
      return contrast([l, l, l], 0.3);
    },
  },
  {
    name: 'Vintage Fade',
    grade: (c) => {
      const faded = saturate(c, 0.75).map((v) => 0.08 + v * 0.84) as unknown as Rgb;
      return [faded[0] + 0.03, faded[1] + 0.01, faded[2] - 0.03];
    },
  },
];

let built: readonly { name: string; look: string }[] | null = null;

/** Each built-in look by name, as kept in a clip's settings. Made the first time they're asked for. */
export function builtInLooks(): readonly { name: string; look: string }[] {
  built ??= GRADES.map(({ name, grade }) => ({
    name,
    look: encodeLut(lutFrom(name, SIZE, (r, g, b) => clampRgb(grade([r, g, b])))),
  }));
  return built;
}
