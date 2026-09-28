import type { Command } from 'prosemirror-state';

import { selectionPara, styledPara, updatePara } from '../../shared/editor/paragraph';
import { docAttrs } from '../../shared/model/document';
import type { Border, ParagraphBorders, ParaProps } from '../../shared/model/types';

import { drawn } from './borderGroups';

export type BorderSide = keyof ParagraphBorders;

const SIDES: BorderSide[] = ['top', 'bottom', 'left', 'right', 'between'];
const OUTSIDE: BorderSide[] = ['top', 'bottom', 'left', 'right'];

/**
 * Word's border: a half-point single line, one point from the text above
 * and below it and four beside it.
 */
export function defaultBorder(side: BorderSide): Border {
  const beside = side === 'left' || side === 'right';
  return { style: 'single', width: 0.5, color: 'auto', space: beside ? 4 : 1 };
}

/** Takes away a border the paragraph's style draws. */
const NO_BORDER: Border = { style: 'none', width: 0, color: 'auto', space: 0 };

/** The Borders menu's paragraph choices, and the sides each one draws. */
export const BORDER_CHOICES = {
  bottom: { label: 'Bottom Border', sides: ['bottom'] },
  top: { label: 'Top Border', sides: ['top'] },
  left: { label: 'Left Border', sides: ['left'] },
  right: { label: 'Right Border', sides: ['right'] },
  none: { label: 'No Border', sides: [] },
  all: { label: 'All Borders', sides: SIDES },
  outside: { label: 'Outside Borders', sides: OUTSIDE },
  inside: { label: 'Inside Borders', sides: ['between'] },
} satisfies Record<string, { label: string; sides: BorderSide[] }>;

export type BorderChoice = keyof typeof BORDER_CHOICES;

export const isBorderChoice = (value: string): value is BorderChoice =>
  Object.hasOwn(BORDER_CHOICES, value);

/** Whether the paragraph draws every side of a choice (No Border: none at all). */
export function hasBorders(para: ParaProps, choice: BorderChoice): boolean {
  const { sides } = BORDER_CHOICES[choice];
  if (!sides.length) return !SIDES.some((side) => drawn(para.borders?.[side]));
  return sides.every((side) => drawn(para.borders?.[side]));
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Gives the selected paragraphs the borders `next` makes of their own.
 * Only what differs from the style is stored: a side the style draws and
 * the paragraph doesn't becomes an explicit `none`.
 */
function setBorders(next: (borders: ParagraphBorders) => ParagraphBorders): Command {
  return (state, dispatch, view) => {
    const { styles } = docAttrs(state.doc);
    return updatePara((para, node) => {
      const styled = styledPara(styles, node).borders ?? {};
      const wanted = next(para.borders ?? {});
      const direct: ParagraphBorders = {};
      for (const side of SIDES) {
        const border = wanted[side];
        if (drawn(border)) {
          if (!same(border, styled[side])) direct[side] = border;
        } else if (drawn(styled[side])) direct[side] = NO_BORDER;
      }
      return { borders: Object.keys(direct).length ? direct : null };
    })(state, dispatch, view);
  };
}

/** Gives the selected paragraphs exactly these borders, as the Borders and Shading dialog does. */
export const setParagraphBorders = (borders: ParagraphBorders): Command =>
  setBorders(() => borders);

/**
 * A Borders menu choice: No Border takes every side away; the others draw
 * their sides, or take them away when the selection has them all already.
 */
export const applyBorders =
  (choice: BorderChoice): Command =>
  (state, dispatch, view) => {
    const { sides } = BORDER_CHOICES[choice];
    const on = sides.length > 0 && !hasBorders(selectionPara(state), choice);
    return setBorders((borders) => {
      if (!sides.length) return {};
      const out = { ...borders };
      for (const side of sides) {
        const current = borders[side];
        out[side] = on ? (drawn(current) ? current : defaultBorder(side)) : NO_BORDER;
      }
      return out;
    })(state, dispatch, view);
  };
