import { colorCss } from './css';

/**
 * Text boxes: paragraphs in a frame, anchored before a block of the text
 * as Word anchors a shape to a paragraph, and placed from there.
 */

/** How the text flows around a box, as Word's Wrap Text names it. */
export type BoxWrap = 'square' | 'topBottom' | 'front' | 'behind';

export interface BoxLine {
  /** In points. */
  width: number;
  color: string;
}

export interface BoxAttrs {
  name: string;
  /** Size in points; a null height grows with the text. */
  width: number;
  height: number | null;
  wrap: BoxWrap;
  /** From the left of the column and the top of the block it is anchored to, in points. */
  x: number;
  y: number;
  /** Fill colour, null for none. */
  fill: string | null;
  /** Outline, null for none. */
  line: BoxLine | null;
}

/** Word's default outline, a ¾-point line in the text colour. */
export const DEFAULT_LINE: BoxLine = { width: 0.75, color: 'text1' };

export const DEFAULT_BOX: BoxAttrs = {
  name: '',
  width: 144,
  height: null,
  wrap: 'square',
  x: 0,
  y: 0,
  fill: 'background1',
  line: DEFAULT_LINE,
};

/** Word's internal margins: a tenth of an inch either side, a twentieth above and below. */
export const BOX_PADDING = { x: 7.2, y: 3.6 };
/** Word's distance from the text beside a square-wrapped box, 0.13 inch. */
export const WRAP_DISTANCE = 9.36;

export interface BoxCss {
  /** The frame: where it sits and how big. */
  frame: Record<string, string>;
  /** The text inside: its fill, outline and margins. */
  body: Record<string, string>;
}

/**
 * A box's CSS. Square wrap floats it to the side of the column its middle
 * is nearer, so the text runs down the other; `column` is the column's width
 * in points, or null when unknown, when it floats left.
 */
export function boxDeclarations(attrs: BoxAttrs, column: number | null): BoxCss {
  const { width, height, wrap, x, y, fill, line } = attrs;
  const pt = (value: number) => `${Math.round(value * 100) / 100}pt`;
  const frame: Record<string, string> = { width: pt(width), 'margin-top': pt(y) };
  if (height !== null) frame.height = pt(height);
  if (wrap === 'square') {
    const right = column !== null && x + width / 2 > column / 2;
    frame.float = right ? 'right' : 'left';
    frame['margin-left'] = pt(right ? WRAP_DISTANCE : x);
    frame['margin-right'] = pt(right ? column - x - width : WRAP_DISTANCE);
  } else {
    frame['margin-left'] = pt(x);
    if (wrap !== 'topBottom') {
      frame.position = 'absolute';
      frame['z-index'] = wrap === 'front' ? '1' : '-1';
    }
  }
  const body: Record<string, string> = {
    padding: `${BOX_PADDING.y}pt ${BOX_PADDING.x}pt`,
    background: colorCss(fill ?? undefined) ?? 'transparent',
    border: line ? `${line.width}pt solid ${colorCss(line.color) ?? '#000000'}` : 'none',
  };
  return { frame, body };
}
