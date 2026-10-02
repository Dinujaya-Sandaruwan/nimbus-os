/**
 * Number formats for the Format pane's spin boxes: points, percents,
 * degrees and plain numbers, each read back from what is typed.
 */

const readNumber = (text: string): number | null => {
  const value = Number.parseFloat(text.replace(/[^\d.eE+-]/g, ''));
  return Number.isFinite(value) ? value : null;
};

const trim = (value: number) => String(Math.round(value * 100) / 100);

export interface SpinSpec {
  format: (value: number) => string;
  parse: (text: string) => number | null;
  step: number;
  min: number;
  max: number;
}

/** Line widths and font sizes. */
export const POINTS: SpinSpec = {
  format: (value) => `${trim(value)} pt`,
  parse: readNumber,
  step: 0.25,
  min: 0,
  max: 1584,
};

export const percent = (min: number, max: number, step = 1): SpinSpec => ({
  format: (value) => `${trim(value)}%`,
  parse: readNumber,
  step,
  min,
  max,
});

export const DEGREES: SpinSpec = {
  format: (value) => `${trim(value)}°`,
  parse: readNumber,
  step: 1,
  min: 0,
  max: 360,
};

export const count = (min: number, max: number): SpinSpec => ({
  format: (value) => trim(value),
  parse: readNumber,
  step: 1,
  min,
  max,
});
