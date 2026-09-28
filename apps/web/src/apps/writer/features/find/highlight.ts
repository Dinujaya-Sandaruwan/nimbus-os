import { Plugin, PluginKey, type Command, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { findAll, FIND_DEFAULTS, type FindOptions, type Match } from './search';

import './highlight.css';

/**
 * What's being searched for, shared by the Navigation pane and the Find
 * and Replace dialog, with every match found, highlighted as Word does.
 */
export interface SearchState {
  query: string;
  options: FindOptions;
  /** Whether to paint the matches: the pane's results, or the dialog's Highlight All. */
  highlight: boolean;
  matches: Match[];
  decorations: DecorationSet;
}

export const searchKey = new PluginKey<SearchState>('writerSearch');

const EMPTY: SearchState = {
  query: '',
  options: FIND_DEFAULTS,
  highlight: false,
  matches: [],
  decorations: DecorationSet.empty,
};

type SearchMeta = Partial<Pick<SearchState, 'query' | 'options' | 'highlight'>>;

function searched(state: EditorState, next: Omit<SearchState, 'matches' | 'decorations'>) {
  const matches = next.query ? findAll(state.doc, next.query, next.options) : [];
  const decorations = next.highlight
    ? DecorationSet.create(
        state.doc,
        matches.map((match) => Decoration.inline(match.from, match.to, { class: 'w-found' })),
      )
    : DecorationSet.empty;
  return { ...next, matches, decorations };
}

export function searchPlugin(): Plugin<SearchState> {
  return new Plugin<SearchState>({
    key: searchKey,
    state: {
      init: () => EMPTY,
      apply: (tr, value, _old, state) => {
        const meta = tr.getMeta(searchKey) as SearchMeta | undefined;
        if (meta) return searched(state, { ...value, ...meta });
        return tr.docChanged && value.query ? searched(state, value) : value;
      },
    },
    props: {
      // The selected result stands out from the rest, as the pane steps through them.
      decorations: (state) => {
        const search = searchOf(state);
        const match = search.highlight ? search.matches[currentMatch(state)] : undefined;
        return match
          ? search.decorations.add(state.doc, [
              Decoration.inline(match.from, match.to, { class: 'w-found-current' }),
            ])
          : search.decorations;
      },
    },
  });
}

/** The search as it stands. */
export const searchOf = (state: EditorState): SearchState => searchKey.getState(state) ?? EMPTY;

/** Searches for new text or with new options, leaving the undo history alone. */
export function setSearch(meta: SearchMeta): Command {
  return (state, dispatch) => {
    dispatch?.(state.tr.setMeta(searchKey, meta).setMeta('addToHistory', false));
    return true;
  };
}

/** The match the selection is, as the pane counts "Result 2 of 5", or -1. */
export function currentMatch(state: EditorState): number {
  const { from, to } = state.selection;
  return searchOf(state).matches.findIndex((match) => match.from === from && match.to === to);
}
