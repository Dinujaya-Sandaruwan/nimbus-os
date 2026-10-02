/**
 * Laying out a graphic's text: its lines, where each starts and how big
 * the block is, measured against the anchor its Position puts on the
 * picture. The anchor sits at the aligned edge (left, centre or right) and
 * the block's vertical middle, so text grows evenly as lines are added.
 */

export type TextAlign = 'left' | 'center' | 'right';

export interface TextStyle {
  /** Font size in the graphic's pixels. */
  size: number;
  /** Extra space between letters, in thousandths of an em, as Premiere's Tracking. */
  tracking: number;
  /** Extra space between lines, in pixels, as Premiere's Leading. */
  leading: number;
  align: TextAlign;
}

export interface Line {
  text: string;
  /** Left edge from the anchor. */
  x: number;
  /** Vertical middle of the line from the anchor. */
  y: number;
  width: number;
}

export interface TextBlock {
  lines: Line[];
  /** The block's box, from the anchor. */
  left: number;
  top: number;
  width: number;
  height: number;
  lineHeight: number;
}

/** Line height as a share of the font size, before leading. */
export const LINE_HEIGHT = 1.2;

/** The space tracking adds after each letter, in pixels. */
export function letterSpacing(style: TextStyle): number {
  return (style.tracking / 1000) * style.size;
}

/** Letters as a reader sees them, so an emoji or accented letter gets one gap. */
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Lays out `text` a line per newline. `measure` gives a line's width
 * without tracking, which is added here between its letters.
 */
export function layoutText(
  text: string,
  style: TextStyle,
  measure: (line: string) => number,
): TextBlock {
  const spacing = letterSpacing(style);
  const lineHeight = Math.max(1, style.size * LINE_HEIGHT + style.leading);
  const texts = text.split(/\r?\n/);
  const height = lineHeight * texts.length;
  const top = -height / 2;
  const lines = texts.map((line, i) => {
    const letters = [...graphemes.segment(line)].length;
    const width = Math.max(0, measure(line) + spacing * Math.max(0, letters - 1));
    const x = style.align === 'left' ? 0 : style.align === 'center' ? -width / 2 : -width;
    return { text: line, x, y: top + lineHeight * (i + 0.5), width };
  });
  const left = Math.min(...lines.map((l) => l.x));
  const right = Math.max(...lines.map((l) => l.x + l.width));
  return { lines, left, top, width: right - left, height, lineHeight };
}
