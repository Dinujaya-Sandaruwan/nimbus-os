import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import type { Watermark } from '../../shared/model/types';

export const WATERMARK_DIALOG = 'watermark';

/** Word's text watermarks: Calibri in silver, half see-through. */
export const WATERMARK_FONT = 'Calibri';
export const WATERMARK_COLOR = '#c0c0c0';

/** The words the Printed Watermark dialog lists for its Text box. */
export const WATERMARK_TEXTS = [
  'ASAP',
  'CONFIDENTIAL',
  'COPY',
  'DO NOT COPY',
  'DRAFT',
  'ORIGINAL',
  'PERSONAL',
  'SAMPLE',
  'TOP SECRET',
  'URGENT',
] as const;

/** The Size box's choices, after Auto. */
export const WATERMARK_SIZES = [36, 40, 44, 48, 54, 60, 66, 72, 80, 90, 96, 105, 120, 144] as const;

/** The Scale box's choices, after Auto. */
export const WATERMARK_SCALES = [5, 2, 1.5, 1, 0.5] as const;

export const textWatermark = (text: string, diagonal = true): Watermark => ({
  kind: 'text',
  text,
  font: WATERMARK_FONT,
  color: WATERMARK_COLOR,
  diagonal,
  semitransparent: true,
});

export interface WatermarkPreset {
  name: string;
  watermark: Watermark;
}

const presets = (...texts: string[]): WatermarkPreset[] =>
  texts.flatMap((text) => [
    { name: `${text} 1`, watermark: textWatermark(text, true) },
    { name: `${text} 2`, watermark: textWatermark(text, false) },
  ]);

/** Design ▸ Watermark's gallery: each text laid diagonally (1) and across (2). */
export const WATERMARK_GALLERY: readonly { heading: string; presets: WatermarkPreset[] }[] = [
  { heading: 'Confidential', presets: presets('CONFIDENTIAL', 'DO NOT COPY') },
  { heading: 'Disclaimers', presets: presets('DRAFT', 'SAMPLE') },
  { heading: 'Urgent', presets: presets('ASAP', 'URGENT') },
];

export const currentWatermark = (state: EditorState): Watermark | null =>
  docAttrs(state.doc).watermark;

/** Marks every page with a watermark, or takes it off for null. */
export const setWatermark =
  (watermark: Watermark | null): Command =>
  (state, dispatch) => {
    if (watermark?.kind === 'text' && !watermark.text?.trim()) return false;
    if (watermark?.kind === 'picture' && !watermark.src) return false;
    dispatch?.(state.tr.setDocAttribute('watermark', watermark));
    return true;
  };

/** Whether two watermarks draw the same, to tick the gallery's current one. */
export const sameWatermark = (a: Watermark | null, b: Watermark | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.kind === b.kind &&
    a.text === b.text &&
    a.font === b.font &&
    a.size === b.size &&
    a.color === b.color &&
    a.src === b.src &&
    a.scale === b.scale &&
    a.diagonal === b.diagonal &&
    a.semitransparent === b.semitransparent);

/**
 * The size Auto gives a text watermark, in points: wide enough to cross
 * the text area, and never taller than it. Turned diagonal, the line and
 * its height together fit the square in the middle of the text area.
 * `perPoint` is the text's width set at one point.
 */
export function autoSize(
  area: { width: number; height: number },
  perPoint: number,
  diagonal: boolean,
): number {
  if (perPoint <= 0) return WATERMARK_SIZES[0];
  const size = diagonal
    ? (Math.min(area.width, area.height) * Math.SQRT2) / (perPoint + 1)
    : area.width / perPoint;
  return Math.max(1, Math.min(size, area.height / 1.2));
}
