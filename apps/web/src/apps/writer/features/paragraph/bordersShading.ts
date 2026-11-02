import type { Command } from 'prosemirror-state';

import { chain } from '../../shared/editor/chain';
import { setRun } from '../../shared/editor/format';
import { setPara } from '../../shared/editor/paragraph';
import { docAttrs } from '../../shared/model/document';
import type { Border, BorderStyle, PageSetup, ParagraphBorders } from '../../shared/model/types';

import { drawn } from './borderGroups';
import { setParagraphBorders, type BorderSide } from './borders';

export const BORDERS_DIALOG = 'bordersShading';

export type ApplyTo = 'paragraph' | 'text';
export type BoxSetting = 'none' | 'box' | 'custom';
export type PageSide = 'top' | 'bottom' | 'left' | 'right';
export type PageBorders = NonNullable<PageSetup['borders']>;

/** The line the Style, Color and Width boxes draw with. */
export interface Pen {
  style: Exclude<BorderStyle, 'none'>;
  width: number;
  color: string;
}

/** Word's pen when nothing is drawn yet: a half-point single line, Automatic. */
export const PEN: Pen = { style: 'single', width: 0.5, color: 'auto' };

/** The line styles Word lists, thinnest first. */
export const LINE_STYLES: readonly (readonly [Pen['style'], string])[] = [
  ['single', 'Single'],
  ['dotted', 'Dotted'],
  ['dashed', 'Dashed'],
  ['dotDash', 'Dot dash'],
  ['double', 'Double'],
  ['triple', 'Triple'],
  ['thick', 'Thick'],
  ['wave', 'Wave'],
];

/** The widths Word offers, in points. */
export const LINE_WIDTHS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6] as const;

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

/** A width as Word writes it: "½ pt", "2 ¼ pt". */
export function widthLabel(width: number): string {
  const whole = Math.floor(width);
  const part = FRACTIONS[String(width - whole)];
  if (!part) return `${width} pt`;
  return whole ? `${whole} ${part} pt` : `${part} pt`;
}

export const PARAGRAPH_SIDES: BorderSide[] = ['top', 'bottom', 'left', 'right', 'between'];
export const PAGE_SIDES: PageSide[] = ['top', 'bottom', 'left', 'right'];
const OUTSIDE: PageSide[] = PAGE_SIDES;

/** How far a new border sits from what it surrounds, in points. */
export type Spacing = (side: BorderSide) => number;

/** Paragraph borders sit a point above and below the text and four beside it. */
export const paragraphSpace: Spacing = (side) => (side === 'left' || side === 'right' ? 4 : 1);
/** Page borders sit 24pt in from the edge of the page. */
export const pageSpace: Spacing = () => 24;

const sameLine = (a: Border, b: Border) =>
  a.style === b.style && a.width === b.width && a.color === b.color;

/** The pen a border was drawn with. */
export const penOf = (border: Border): Pen => ({
  style: border.style === 'none' ? 'single' : border.style,
  width: border.width,
  color: border.color,
});

/** The pen the dialog starts with: the first side drawn, or Word's own. */
export function firstPen(borders: ParagraphBorders): Pen {
  const side = PARAGRAPH_SIDES.map((name) => borders[name]).find(drawn);
  return side ? penOf(side) : PEN;
}

/**
 * Which Setting the borders make: None when nothing is drawn, Box when
 * the four outside sides are one line and nothing else is, else Custom.
 */
export function boxSetting(borders: ParagraphBorders): BoxSetting {
  const sides = PARAGRAPH_SIDES.filter((side) => drawn(borders[side]));
  if (!sides.length) return 'none';
  const top = borders.top;
  const box =
    !drawn(borders.between) &&
    drawn(top) &&
    OUTSIDE.every((side) => {
      const border = borders[side];
      return drawn(border) && sameLine(border, top);
    });
  return box ? 'box' : 'custom';
}

const line = (pen: Pen, side: BorderSide, space: Spacing, old?: Border): Border => ({
  ...pen,
  space: drawn(old) ? old.space : space(side),
});

/** Setting ▸ Box: the four outside sides in the pen, keeping their spacing. */
export function boxed(borders: ParagraphBorders, pen: Pen, space: Spacing): ParagraphBorders {
  const out: ParagraphBorders = {};
  for (const side of OUTSIDE) out[side] = line(pen, side, space, borders[side]);
  return out;
}

/**
 * A click on a side in the preview: takes the side away when the pen
 * drew it, else draws it in the pen.
 */
export function toggleSide(
  borders: ParagraphBorders,
  side: BorderSide,
  pen: Pen,
  space: Spacing,
): ParagraphBorders {
  const old = borders[side];
  if (drawn(old) && sameLine(old, { ...pen, space: 0 }))
    return Object.fromEntries(Object.entries(borders).filter(([name]) => name !== side));
  return { ...borders, [side]: line(pen, side, space, old) };
}

/** A Borders or Page Border tab as it stands: the sides, the pen and the Setting pressed. */
export interface BorderDraft {
  borders: ParagraphBorders;
  pen: Pen;
  setting: BoxSetting;
}

export const borderDraft = (borders: ParagraphBorders): BorderDraft => ({
  borders: drawnSides(borders),
  pen: firstPen(borders),
  setting: boxSetting(borders),
});

/** None takes every side away, Box draws the outside in the pen, Custom waits for clicks. */
export function pickSetting(draft: BorderDraft, setting: BoxSetting, space: Spacing): BorderDraft {
  if (setting === 'none') return { ...draft, borders: {}, setting };
  if (setting === 'box')
    return { ...draft, borders: boxed(draft.borders, draft.pen, space), setting };
  return { ...draft, setting };
}

/**
 * A new style, colour or width. With None or Box pressed it redraws the
 * box in it, as Word does; with Custom it waits for the next side clicked.
 */
export function pickPen(draft: BorderDraft, patch: Partial<Pen>, space: Spacing): BorderDraft {
  const pen = { ...draft.pen, ...patch };
  if (draft.setting === 'custom') return { ...draft, pen };
  return { pen, borders: boxed(draft.borders, pen, space), setting: 'box' };
}

/** A side clicked in the preview, which makes the Setting Custom. */
export function clickSide(draft: BorderDraft, side: BorderSide, space: Spacing): BorderDraft {
  const borders = toggleSide(draft.borders, side, draft.pen, space);
  return { ...draft, borders, setting: boxSetting(borders) === 'none' ? 'none' : 'custom' };
}

/** Only the sides that draw, so an untouched dialog compares equal to what it started with. */
export function drawnSides<T extends ParagraphBorders>(borders: T): T {
  const out: ParagraphBorders = {};
  for (const side of PARAGRAPH_SIDES) {
    const border = borders[side];
    if (drawn(border)) out[side] = border;
  }
  return out as T;
}

/** A text border is one box: its top side stands for all four. */
export const textBox = (borders: ParagraphBorders): Border | null =>
  drawn(borders.top) ? { ...borders.top, space: 0 } : null;

export const boxOfText = (border: Border | undefined): ParagraphBorders =>
  drawn(border) ? { top: border, bottom: border, left: border, right: border } : {};

/** What OK changes; each part is left out when the dialog didn't change it. */
export interface BordersShadingChange {
  applyTo: ApplyTo;
  borders?: ParagraphBorders;
  page?: PageBorders;
  /** A colour, or `auto` for No Color. */
  shading?: string;
}

/** Applies the dialog's changes as one step to undo. */
export function applyBordersShading(change: BordersShadingChange): Command {
  const commands: Command[] = [];
  const text = change.applyTo === 'text';
  const { borders, shading, page } = change;
  if (borders)
    commands.push(
      text ? setRun({ border: textBox(borders) }) : setParagraphBorders(drawnSides(borders)),
    );
  if (shading !== undefined)
    commands.push(
      text ? setRun({ shading: shading === 'auto' ? null : shading }) : setPara({ shading }),
    );
  if (page)
    commands.push((state, dispatch) => {
      const next: PageSetup = { ...docAttrs(state.doc).page };
      const sides = drawnSides(page);
      if (Object.keys(sides).length) next.borders = sides;
      else delete next.borders;
      dispatch?.(state.tr.setDocAttribute('page', next));
      return true;
    });
  return chain(...commands);
}
