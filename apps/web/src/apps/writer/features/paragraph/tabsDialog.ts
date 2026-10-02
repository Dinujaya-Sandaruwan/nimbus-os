import type { Command } from 'prosemirror-state';

import { chain } from '../../shared/editor/chain';
import { editTabs, type TabsDraft } from '../../shared/editor/tabStops';
import { docAttrs } from '../../shared/model/document';
import type { TabAlign, TabLeader } from '../../shared/model/types';

/** The Tabs dialog: setting the selected paragraphs' stops and the default interval. */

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

const changes = (draft: TabsDraft) =>
  draft.clearAll || draft.set.length > 0 || draft.cleared.length > 0;

/** OK: applies the draft to each selected paragraph, and the default stops to the document. */
export function applyTabs(draft: TabsDraft, defaultTab: number): Command {
  const stops: Command = (state, dispatch) => changes(draft) && editTabs(draft)(state, dispatch);
  const interval: Command = (state, dispatch) => {
    const { settings } = docAttrs(state.doc);
    if (Math.abs(settings.defaultTab - defaultTab) < 0.05) return false;
    dispatch?.(state.tr.setDocAttribute('settings', { ...settings, defaultTab }));
    return true;
  };
  return chain(stops, interval);
}
