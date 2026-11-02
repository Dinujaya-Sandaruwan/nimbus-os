import type { TickLabelPosition } from '../../../shared/model/charts';
import { lineHeight, textWidth, wrapText } from './textMetrics';

/**
 * How an axis' labels fit along it, decided as Excel decides: straight
 * when they fit, wrapped onto a few lines when words do, turned 45° when
 * they don't, and only every second (third...) one shown when even turned
 * labels would overlap.
 */

export interface PlannedLabel {
  /** Slot (or tick) index along the axis. */
  index: number;
  lines: string[];
}

export interface LabelPlan {
  labels: PlannedLabel[];
  rotate: number;
  /** Room the labels take across the axis, in pixels. */
  thickness: number;
}

const PAD = 4;
const SIN45 = Math.SQRT1_2;

/** Truncates `text` with an ellipsis to fit `width`. */
export function clip(text: string, size: number, width: number): string {
  if (textWidth(text, size) <= width) return text;
  let cut = text;
  while (cut.length > 1 && textWidth(`${cut}…`, size) > width) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/**
 * Labels laid along a horizontal axis, `spacing` pixels apart. Rotated
 * labels are clipped to `maxSpan` pixels of text.
 */
export function planHorizontal(
  texts: readonly string[],
  spacing: number,
  size: number,
  maxSpan: number,
): LabelPlan {
  const lh = lineHeight(size);
  const room = spacing - PAD;
  const widths = texts.map((text) => textWidth(text, size));
  const widest = Math.max(0, ...widths);
  if (widest <= room)
    return {
      labels: texts.map((text, index) => ({ index, lines: [text] })),
      rotate: 0,
      thickness: texts.length ? lh : 0,
    };
  // Wrapped onto up to three lines, when every word fits the slot.
  const wrapped = texts.map((text) => wrapText(text, size, room));
  if (
    room > size * 2 &&
    wrapped.every(
      (lines) => lines.length <= 3 && lines.every((line) => textWidth(line, size) <= room),
    )
  ) {
    const most = Math.max(1, ...wrapped.map((lines) => lines.length));
    return {
      labels: wrapped.map((lines, index) => ({ index, lines })),
      rotate: 0,
      thickness: most * lh,
    };
  }
  // Turned 45°: each label needs its line height over sin 45° of the axis.
  const step = Math.max(1, Math.ceil(lh / SIN45 / Math.max(spacing, 0.01)));
  const labels: PlannedLabel[] = [];
  for (let index = 0; index < texts.length; index += step)
    labels.push({ index, lines: [clip(texts[index] ?? '', size, maxSpan)] });
  const span = Math.min(widest, maxSpan);
  return { labels, rotate: -45, thickness: span * SIN45 + lh * SIN45 };
}

/**
 * Labels laid down a vertical axis (a bar chart's categories), `spacing`
 * pixels apart, wrapping past `maxWidth`.
 */
export function planVertical(
  texts: readonly string[],
  spacing: number,
  size: number,
  maxWidth: number,
): LabelPlan {
  const lh = lineHeight(size);
  const step = Math.max(1, Math.ceil(lh / Math.max(spacing, 0.01)));
  const linesFit = Math.max(1, Math.floor((spacing * step) / lh));
  const labels: PlannedLabel[] = [];
  let widest = 0;
  for (let index = 0; index < texts.length; index += step) {
    const text = texts[index] ?? '';
    const lines =
      textWidth(text, size) <= maxWidth
        ? [text]
        : wrapText(text, size, maxWidth, linesFit).map((line) => clip(line, size, maxWidth));
    for (const line of lines) widest = Math.max(widest, textWidth(line, size));
    labels.push({ index, lines });
  }
  return { labels, rotate: 0, thickness: widest };
}

/**
 * Where an axis' labels go, given the axis they cross: `low` and `high`
 * are the pixels of that axis' ends, `line` where this axis is drawn.
 * Labels sit at `at`, on the side `dir` points (+1 right or down, -1 left
 * or up). "Next to axis" labels follow the line but stay on the low side,
 * so they overlap all-negative columns just as Excel's do.
 */
export function labelAnchor(
  position: TickLabelPosition,
  low: number,
  high: number,
  line: number,
): { at: number; dir: 1 | -1 } | null {
  const lowDir = low >= high ? 1 : -1;
  if (position === 'none') return null;
  if (position === 'low') return { at: low, dir: lowDir };
  if (position === 'high') return { at: high, dir: lowDir === 1 ? -1 : 1 };
  return { at: line, dir: lowDir };
}
