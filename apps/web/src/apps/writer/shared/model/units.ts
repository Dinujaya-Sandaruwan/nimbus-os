/**
 * Lengths. Writer keeps them in points, as Word shows them; Word's files
 * use twips (1/20 pt), half-points and EMUs, and the screen uses CSS
 * pixels at 96 per inch.
 */

export const PX_PER_PT = 96 / 72;
export const PT_PER_INCH = 72;
export const PT_PER_CM = 72 / 2.54;

export const ptToPx = (pt: number): number => pt * PX_PER_PT;
export const pxToPt = (px: number): number => px / PX_PER_PT;

export const twipsToPt = (twips: number): number => twips / 20;
export const ptToTwips = (pt: number): number => Math.round(pt * 20);

/** English Metric Units: 914400 per inch, so 12700 per point. */
export const emuToPt = (emu: number): number => emu / 12700;
export const ptToEmu = (pt: number): number => Math.round(pt * 12700);

/** Rounds to a hundredth of a point, enough to hide float noise. */
export const roundPt = (pt: number): number => Math.round(pt * 100) / 100;

export type MeasureUnit = 'in' | 'cm' | 'mm' | 'pt' | 'pi';

const PER_UNIT: Record<MeasureUnit, number> = {
  in: PT_PER_INCH,
  cm: PT_PER_CM,
  mm: PT_PER_CM / 10,
  pt: 1,
  pi: 12,
};

/** How far one click of a length's spin arrows moves it, in points: a tenth of the unit, or a point. */
export const LENGTH_STEP: Record<MeasureUnit, number> = {
  in: PT_PER_INCH / 10,
  cm: PT_PER_CM / 10,
  mm: PT_PER_CM / 10,
  pt: 1,
  pi: 12,
};

const UNIT_LABELS: Record<MeasureUnit, string> = {
  in: '"',
  cm: ' cm',
  mm: ' mm',
  pt: ' pt',
  pi: ' pi',
};

/** Shows a length the way Word's dialogs do, e.g. `1"` or `2.54 cm`. */
export function formatLength(pt: number, unit: MeasureUnit): string {
  const value = pt / PER_UNIT[unit];
  const digits = unit === 'pt' ? 1 : 2;
  const text = Number(value.toFixed(digits)).toString();
  return `${text}${UNIT_LABELS[unit]}`;
}

/**
 * Reads a length typed into a field: a number with an optional unit
 * (in, ", cm, mm, pt, pi, li for lines of 12 pt). Bare numbers are in
 * `unit`. Returns null when it isn't a length.
 */
export function parseLength(text: string, unit: MeasureUnit): number | null {
  const match = /^\s*(-?\d*(?:[.,]\d+)?)\s*(in|"|”|cm|mm|pt|pi|li)?\s*$/i.exec(text);
  if (!match?.[1] || match[1] === '-') return null;
  const value = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const suffix = match[2]?.toLowerCase();
  if (!suffix) return value * PER_UNIT[unit];
  if (suffix === '"' || suffix === '”') return value * PT_PER_INCH;
  if (suffix === 'li') return value * 12;
  return value * PER_UNIT[suffix as MeasureUnit];
}

/** Inches for people in the US, centimetres for everyone else, as Word picks. */
export function defaultUnit(
  locale = typeof navigator === 'undefined' ? 'en-US' : navigator.language,
): MeasureUnit {
  return /^en-(US|LR)$|^my\b/i.test(locale) ? 'in' : 'cm';
}

/** Word's line weights for outlines, in points, as its Weight menus list them. */
export const LINE_WEIGHTS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];

/** A line weight as Word writes it: ¾ pt, 1½ pt. */
export function weightLabel(points: number): string {
  const whole = Math.floor(points);
  const part = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[points - whole] ?? '';
  return `${whole || ''}${part} pt`;
}
