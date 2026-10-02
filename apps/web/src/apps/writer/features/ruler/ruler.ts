import type { Node as PMNode } from 'prosemirror-model';

import { numOf } from '../../shared/editor/lists';
import { styledPara } from '../../shared/editor/paragraph';
import { listLevel } from '../../shared/model/numbering';
import type { Numbering, ParaProps, Styles, TabAlign, TabStop } from '../../shared/model/types';
import { PT_PER_CM, PT_PER_INCH, roundPt, type MeasureUnit } from '../../shared/model/units';

/**
 * The rulers' measures: the marks along them, and what dragging their
 * indent markers and margins does. Positions are in points from the left
 * (or top) margin, as Word's rulers count, unless said otherwise.
 */

export interface RulerScale {
  /** Points between numbered marks. */
  major: number;
  /** How many steps between numbers each gets a mark. */
  parts: number;
  /** What the numbers count by. */
  count: number;
  /** What positions snap to as a marker is dragged, in points. */
  snap: number;
}

/** Inches in eighths, centimetres in quarters, points and picas every inch. */
export function rulerScale(unit: MeasureUnit): RulerScale {
  if (unit === 'in') return { major: PT_PER_INCH, parts: 8, count: 1, snap: PT_PER_INCH / 16 };
  if (unit === 'cm' || unit === 'mm')
    return { major: PT_PER_CM, parts: 4, count: 1, snap: PT_PER_CM / 4 };
  return { major: 72, parts: 6, count: unit === 'pt' ? 72 : 6, snap: 6 };
}

export interface Tick {
  pos: number;
  /** 0 for a number, 1 for a half, 2 for the marks between. */
  level: 0 | 1 | 2;
  label?: string;
}

/**
 * The marks from `from` to `to`, numbered counting away from the margin
 * both ways. The margin itself has none; the grey and white meet there.
 */
export function rulerTicks(scale: RulerScale, from: number, to: number): Tick[] {
  const step = scale.major / scale.parts;
  const ticks: Tick[] = [];
  for (let i = Math.ceil(from / step - 1e-6); i * step <= to + 1e-6; i++) {
    if (i === 0) continue;
    const part = ((i % scale.parts) + scale.parts) % scale.parts;
    const pos = i * step;
    if (part === 0)
      ticks.push({ pos, level: 0, label: String((Math.abs(i) / scale.parts) * scale.count) });
    else ticks.push({ pos, level: part * 2 === scale.parts ? 1 : 2 });
  }
  return ticks;
}

export const snapTo = (pos: number, step: number): number => Math.round(pos / step) * step;

export interface Indents {
  left: number;
  right: number;
  /** From the left indent; negative for a hanging indent. */
  first: number;
}

export type IndentMarker = 'first' | 'hanging' | 'left' | 'right';

/** The least room the indents leave for a line, as Word stops a marker short of the other side. */
export const LINE_ROOM = 9;

/**
 * The indents once a marker is dragged to `at`, across a text column
 * `width` wide. The first-line marker moves only the first line; the
 * hanging marker the other lines, the first staying put; the left-indent
 * box both; each stopping short of the right indent, which stops short
 * of them.
 */
export function dragIndent(
  indents: Indents,
  marker: IndentMarker,
  at: number,
  width: number,
): Indents {
  const { left, right, first } = indents;
  const end = width - right - LINE_ROOM;
  switch (marker) {
    case 'first':
      return { ...indents, first: Math.min(at, end) - left };
    case 'hanging': {
      const next = Math.min(at, end);
      return { ...indents, left: next, first: left + first - next };
    }
    case 'left':
      return { ...indents, left: Math.min(at, end - Math.max(0, first)) };
    case 'right':
      return { ...indents, right: width - Math.max(at, Math.max(left, left + first) + LINE_ROOM) };
  }
}

/** Where a marker stands on the ruler. */
export function markerAt(indents: Indents, marker: IndentMarker, width: number): number {
  if (marker === 'first') return indents.left + indents.first;
  if (marker === 'right') return width - indents.right;
  return indents.left;
}

/** The paragraph formatting that gives the indents. */
export const indentPatch = ({ left, right, first }: Indents) => ({
  indentLeft: roundPt(left),
  indentRight: roundPt(right),
  indentFirst: roundPt(first),
});

/**
 * Where a paragraph's text is indented to: its own indents, else its list
 * level's, which list paragraphs take over their style's, else its style's.
 */
export function paragraphIndents(
  node: PMNode,
  para: ParaProps,
  styles: Styles,
  numbering: Numbering,
): Indents {
  const direct = node.attrs.props as ParaProps;
  const num = numOf(node);
  const level = num ? listLevel(numbering, num) : undefined;
  const styled = styledPara(styles, node);
  return {
    left: direct.indentLeft ?? level?.indent ?? styled.indentLeft ?? 0,
    right: para.indentRight ?? 0,
    first: direct.indentFirst ?? (level ? -level.hanging : (styled.indentFirst ?? 0)),
  };
}

/** The stops a paragraph shows, those its style's cleared taken out. */
export const shownStops = (para: ParaProps): TabStop[] =>
  (para.tabs ?? []).filter((stop) => !stop.clear);

/**
 * Where the default stops fall, as the ruler marks them: every interval
 * from the margin, past the paragraph's left indent and its last stop.
 */
export function defaultStops(interval: number, after: number, width: number): number[] {
  if (interval <= 0) return [];
  const stops: number[] = [];
  for (let pos = (Math.floor(after / interval + 1e-6) + 1) * interval; pos < width; pos += interval)
    stops.push(pos);
  return stops;
}

/** The kinds of stop the box at the rulers' corner cycles through, and what Word calls them. */
export const TAB_KINDS: readonly (readonly [TabAlign, string])[] = [
  ['left', 'Left Tab'],
  ['center', 'Center Tab'],
  ['right', 'Right Tab'],
  ['decimal', 'Decimal Tab'],
  ['bar', 'Bar Tab'],
];

export const tabName = (align: TabAlign): string =>
  TAB_KINDS.find(([kind]) => kind === align)?.[1] ?? 'Tab';

export function nextTabKind(align: TabAlign): TabAlign {
  const index = TAB_KINDS.findIndex(([kind]) => kind === align);
  return TAB_KINDS[(index + 1) % TAB_KINDS.length]?.[0] ?? 'left';
}

/** How thick the grey and white band of a ruler is, in pixels. */
export const BAND = 16;

/** Where a stop's mark sits from the stop, so its upright stroke is on it. */
export const TAB_MARK_OFFSET: Record<TabAlign, number> = {
  left: -1.5,
  center: -5,
  right: -8.5,
  decimal: -5,
  bar: -5,
};

/** How far off the ruler a stop is dragged to take it off, in screen pixels. */
export const DRAG_OFF = 24;
