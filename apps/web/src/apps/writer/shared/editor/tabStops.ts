import type { Command } from 'prosemirror-state';

import { docAttrs } from '../model/document';
import type { TabStop } from '../model/types';

import { styledPara, updatePara } from './paragraph';

/**
 * Editing the selected paragraphs' tab stops, as the Tabs dialog and the
 * ruler do. Like Word, an edit records what was set and cleared rather
 * than a finished list, so paragraphs with different stops each keep the
 * ones it didn't touch.
 */

/** Stops closer than a tenth of a point are the same stop. */
const key = (pos: number) => Math.round(pos * 10);

export interface TabsDraft {
  /** Stops set, each replacing any at its position. */
  set: TabStop[];
  /** Positions cleared. */
  cleared: number[];
  /** Clear All: every stop the paragraphs had goes. */
  clearAll: boolean;
}

export const EMPTY_DRAFT: TabsDraft = { set: [], cleared: [], clearAll: false };

/** The stops a paragraph ends up with once the draft is applied to them. */
export function applyDraft(stops: readonly TabStop[], draft: TabsDraft): TabStop[] {
  const cleared = new Set(draft.cleared.map(key));
  const byPos = new Map<number, TabStop>();
  if (!draft.clearAll)
    for (const stop of stops)
      if (!stop.clear && !cleared.has(key(stop.pos))) byPos.set(key(stop.pos), stop);
  for (const stop of draft.set) byPos.set(key(stop.pos), stop);
  return [...byPos.values()].sort((a, b) => a.pos - b.pos);
}

/** Set: adds a stop, or changes the one already at its position. */
export function setStop(draft: TabsDraft, stop: TabStop): TabsDraft {
  return {
    ...draft,
    set: [...draft.set.filter((other) => key(other.pos) !== key(stop.pos)), stop],
    cleared: draft.cleared.filter((pos) => key(pos) !== key(stop.pos)),
  };
}

/** Clear: takes the stop at a position off. */
export function clearStop(draft: TabsDraft, pos: number): TabsDraft {
  return {
    ...draft,
    set: draft.set.filter((stop) => key(stop.pos) !== key(pos)),
    cleared: draft.cleared.some((other) => key(other) === key(pos))
      ? draft.cleared
      : [...draft.cleared, pos],
  };
}

/** Clear All: every stop goes, those set in the dialog too. */
export const clearAll = (shown: readonly TabStop[]): TabsDraft => ({
  set: [],
  cleared: shown.map((stop) => stop.pos),
  clearAll: true,
});

/**
 * The stops a paragraph stores to end up with `wanted` over its style's:
 * those the style lacks or has differently, and a cleared stop for each of
 * the style's it no longer has. Null when the style's are what it wants.
 */
export function directTabs(
  styled: readonly TabStop[] | undefined,
  wanted: readonly TabStop[],
): TabStop[] | null {
  const base = (styled ?? []).filter((stop) => !stop.clear);
  const want = new Map(wanted.map((stop) => [key(stop.pos), stop]));
  const out: TabStop[] = [];
  for (const stop of base)
    if (!want.has(key(stop.pos)))
      out.push({ pos: stop.pos, align: stop.align, leader: stop.leader, clear: true });
  for (const stop of wanted) {
    const inherited = base.find((other) => key(other.pos) === key(stop.pos));
    if (inherited?.align !== stop.align || inherited.leader !== stop.leader)
      out.push({ pos: stop.pos, align: stop.align, leader: stop.leader });
  }
  return out.length ? out.sort((a, b) => a.pos - b.pos) : null;
}

/** Applies a draft to each selected paragraph's stops, storing what differs from its style. */
export function editTabs(draft: TabsDraft): Command {
  return (state, dispatch) => {
    const { styles } = docAttrs(state.doc);
    return updatePara((para, node) => ({
      tabs: directTabs(styledPara(styles, node).tabs, applyDraft(para.tabs ?? [], draft)),
    }))(state, dispatch);
  };
}
