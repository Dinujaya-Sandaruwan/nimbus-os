import type { Command } from 'prosemirror-state';

import { pageOf, setPageSetup } from '../../shared/editor/pageSetup';
import { setPara } from '../../shared/editor/paragraph';
import { clearStop, editTabs, EMPTY_DRAFT, setStop } from '../../shared/editor/tabStops';
import type { Margins, TabAlign, TabStop } from '../../shared/model/types';
import { roundPt } from '../../shared/model/units';

import { indentPatch, type Indents } from './ruler';

/** What the rulers change as their markers are dropped. */

export const setIndents = (indents: Indents): Command => setPara(indentPatch(indents));

/** Clicking the ruler: a stop of the kind at its corner, where it was clicked. */
export const addStop = (pos: number, align: TabAlign): Command =>
  editTabs(setStop(EMPTY_DRAFT, { pos: roundPt(pos), align, leader: 'none' }));

/** Dragging a stop along the ruler, keeping its kind and leader. */
export const moveStop = (from: number, stop: TabStop): Command =>
  editTabs(setStop(clearStop(EMPTY_DRAFT, from), { ...stop, pos: roundPt(stop.pos) }));

/** Dragging a stop off the ruler takes it off. */
export const removeStop = (pos: number): Command => editTabs(clearStop(EMPTY_DRAFT, pos));

export type MarginSide = 'left' | 'right' | 'top' | 'bottom';

/** Dragging where the grey meets the white: that margin, if it leaves room for text. */
export const setMargin =
  (side: MarginSide, value: number): Command =>
  (state, dispatch) => {
    const { margins } = pageOf(state);
    const next: Margins = { ...margins, [side]: roundPt(Math.max(0, value)) };
    return setPageSetup({ margins: next })(state, dispatch);
  };
