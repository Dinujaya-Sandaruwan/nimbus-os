/**
 * Text widths without a canvas, from Calibri's advance widths (in ems),
 * close enough to lay a chart out the way Excel does: where labels wrap,
 * rotate or are skipped, and how much room axes and legends take.
 */

const NARROW = new Set("ijlI|!'.,:;`");
const SEMI = new Set('frtJ()[]{}/\\-"*');
const WIDE = new Set('mwMW%@');

function charWidth(char: string): number {
  if (char === ' ') return 0.226;
  if (char >= '0' && char <= '9') return 0.507;
  if (NARROW.has(char)) return 0.24;
  if (SEMI.has(char)) return 0.33;
  if (WIDE.has(char)) return char === 'm' || char === 'M' ? 0.82 : 0.74;
  if (char >= 'a' && char <= 'z') return 0.48;
  if (char >= 'A' && char <= 'Z') return 0.58;
  // CJK and other wide scripts take a full em.
  return char.charCodeAt(0) > 0x2e80 ? 1 : 0.55;
}

/** The width in pixels of `text` at `size` pixels. */
export function textWidth(text: string, size: number, bold = false): number {
  let ems = 0;
  for (const char of text) ems += charWidth(char);
  return ems * size * (bold ? 1.05 : 1);
}

/** The height of one line of text at `size` pixels. */
export function lineHeight(size: number): number {
  return Math.ceil(size * 1.22);
}

/** Points to CSS pixels. */
export const pt = (points: number) => (points * 4) / 3;

/**
 * Breaks `text` into lines no wider than `width`, at spaces where it can
 * (a word too long for a line stays whole). At most `maxLines` lines; the
 * last is cut with an ellipsis when the text runs on.
 */
export function wrapText(text: string, size: number, width: number, maxLines = Infinity): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && textWidth(candidate, size) > width) {
        lines.push(line);
        line = word;
      } else line = candidate;
    }
    lines.push(line);
  }
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1] ?? '';
  while (last.length > 1 && textWidth(`${last}…`, size) > width) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last}…`;
  return kept;
}
