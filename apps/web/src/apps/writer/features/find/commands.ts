import type { Command, EditorState } from 'prosemirror-state';

import { showPane } from '../../shared/editor/store';

import { searchOf, setSearch } from './highlight';
import { findNext, selectMatch } from './replace';
import type { Match } from './search';

/** The Navigation pane's name in the store, which Ctrl+F shows. */
export const NAVIGATION_PANE = 'navigation';

/** The longest selection Find starts from, as Word's box takes 255 characters. */
const QUERY_MAX = 255;

/** What Find starts searching for: the selected text, when it lies in one paragraph. */
export function selectedQuery(state: EditorState): string | null {
  const { from, to, empty, $from, $to } = state.selection;
  if (empty || $from.parent !== $to.parent || !$from.parent.isTextblock) return null;
  const text = state.doc.textBetween(from, to);
  return text.trim() && text.length <= QUERY_MAX ? text : null;
}

/** Ctrl+F: the Navigation pane, searching for the selected text if any. */
export const findInPane: Command = (state, dispatch, view) => {
  if (!dispatch) return true;
  const query = selectedQuery(state);
  if (query !== null) setSearch({ query, highlight: true })(state, dispatch);
  return showPane(NAVIGATION_PANE)(view?.state ?? state, dispatch);
};

/** The Search box's Find in Document: the Navigation pane, searching for `query`. */
export function findInDocument(query: string): Command {
  return (state, dispatch, view) => {
    if (!dispatch) return true;
    setSearch({ query, highlight: true })(state, dispatch);
    return showPane(NAVIGATION_PANE)(view?.state ?? state, dispatch);
  };
}

/** The pane's up and down arrows, and Enter in its box: the next result, or the one before. */
export function findAgain(backwards = false): Command {
  return (state, dispatch) => {
    const { query, options } = searchOf(state);
    const { tr } = findNext(state, query, options, backwards);
    if (!tr) return false;
    dispatch?.(tr);
    return true;
  };
}

/** Goes to one result, as clicking it in the pane does. */
export function goToMatch(match: Pick<Match, 'from' | 'to'>): Command {
  return (state, dispatch) => {
    dispatch?.(selectMatch(state.tr, match));
    return true;
  };
}
