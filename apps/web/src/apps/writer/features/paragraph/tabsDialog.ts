import type { Command } from 'prosemirror-state';

import { chain } from '../../shared/editor/chain';
import { styledPara, updatePara } from '../../shared/editor/paragraph';
import { docAttrs } from '../../shared/model/document';
import type { TabAlign, TabLeader, TabStop } from '../../shared/model/types';

/**
 * How the Tabs dialog edits the selected paragraphs' tab stops. Like Word,
 * it records what was set and cleared rather than a finished list, so
 * paragraphs with different stops each keep the ones it didn't touch.
 */

/** The Tabs dialog's name in the store, which the app shows it by. */
export const TABS_DIALOG = 'tabs';

export const TAB_ALIGNS: readonly (readonly [TabAlign, string])[] = [
  ['left', 'Left'],
  ['center', 'Center'],
  ['right', 'Right'],
  ['decimal', 'Decimal'],
  ['bar', 'Bar'],
];

export const TAB_LEADERS: readonly (readonly [TabLeader, string])[] = [
  ['none', '1 None'],
  ['dot', '2 .......'],
  ['hyphen', '3 -------'],
  ['underscore', '4 ______'],
];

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

const changes = (draft: TabsDraft) =>
  draft.clearAll || draft.set.length > 0 || draft.cleared.length > 0;

/** OK: applies the draft to each selected paragraph, and the default stops to the document. */
export function applyTabs(draft: TabsDraft, defaultTab: number): Command {
  const stops: Command = (state, dispatch) => {
    if (!changes(draft)) return false;
    const { styles } = docAttrs(state.doc);
    return updatePara((para, node) => ({
      tabs: directTabs(styledPara(styles, node).tabs, applyDraft(para.tabs ?? [], draft)),
    }))(state, dispatch);
  };
  const interval: Command = (state, dispatch) => {
    const { settings } = docAttrs(state.doc);
    if (Math.abs(settings.defaultTab - defaultTab) < 0.05) return false;
    dispatch?.(state.tr.setDocAttribute('settings', { ...settings, defaultTab }));
    return true;
  };
  return chain(stops, interval);
}
