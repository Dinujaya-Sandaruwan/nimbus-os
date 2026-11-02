import { TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';

import { schema } from '../../shared/model/schema';

import { findAll, nextMatch, replacementText, type FindOptions, type Match } from './search';

/**
 * Puts text in place of a run, in the formatting of the run's first
 * character; `\t`, `\v` and `\r` become a tab, a line break and a new
 * paragraph. Returns where the new text ends.
 */
export function replaceRange(tr: Transaction, from: number, to: number, text: string): number {
  const marks = tr.doc.nodeAt(from)?.marks ?? tr.doc.resolve(from).marks();
  tr.delete(from, to);
  let pos = from;
  for (const part of text.split(/([\r\t\v])/)) {
    if (!part) continue;
    if (part === '\r') {
      tr.split(pos);
      pos += 2;
    } else if (part === '\t' || part === '\v') {
      const type = part === '\t' ? schema.nodes.tab : schema.nodes.hard_break;
      tr.insert(pos, type.create(null, null, marks));
      pos += 1;
    } else {
      tr.insert(pos, schema.text(part, marks));
      pos += part.length;
    }
  }
  return pos;
}

/** Selects a match and brings it into view. */
export function selectMatch(tr: Transaction, match: Pick<Match, 'from' | 'to'>): Transaction {
  return tr.setSelection(TextSelection.create(tr.doc, match.from, match.to)).scrollIntoView();
}

/**
 * What Find Next or Replace did: found the next match, replaced one,
 * found nothing, or reached the end (or start) searching one way only.
 */
export type FindResult = 'found' | 'replaced' | 'none' | 'end';

/**
 * The match after a position, or before it going up; searching one way
 * only (Word's Search Down or Up) it stops at the end rather than going
 * round the document.
 */
function matchFrom(matches: Match[], pos: number, backwards: boolean, wrap: boolean) {
  const match = matches[nextMatch(matches, pos, backwards)];
  const wrapped = match && (backwards ? match.to > pos : match.from < pos);
  return wrapped && !wrap ? undefined : match;
}

/** Find Next: selects the match after the selection, or before it going up. */
export function findNext(
  state: EditorState,
  query: string,
  options: FindOptions,
  backwards = false,
  wrap = true,
): { result: FindResult; tr?: Transaction } {
  const matches = findAll(state.doc, query, options);
  if (!matches.length) return { result: 'none' };
  const { from, to } = state.selection;
  const match = matchFrom(matches, backwards ? from : to, backwards, wrap);
  return match ? { result: 'found', tr: selectMatch(state.tr, match) } : { result: 'end' };
}

/**
 * Replace: when the selection is a match, puts the replacement in for it
 * and selects the next; else, as Word does, only finds the next.
 */
export function replaceNext(
  state: EditorState,
  query: string,
  replacement: string,
  options: FindOptions,
  backwards = false,
  wrap = true,
): { result: FindResult; tr?: Transaction } {
  const { from, to } = state.selection;
  const matches = findAll(state.doc, query, options);
  const current = matches.find((match) => match.from === from && match.to === to);
  if (!current) return findNext(state, query, options, backwards, wrap);
  const tr = state.tr;
  const end = replaceRange(tr, from, to, replacementText(replacement, current, options));
  const next = matchFrom(findAll(tr.doc, query, options), backwards ? from : end, backwards, wrap);
  if (next) selectMatch(tr, next);
  else tr.setSelection(TextSelection.create(tr.doc, end));
  return { result: 'replaced', tr: tr.scrollIntoView() };
}

/** Replace All: every match, last first so the earlier ones stay where they were found. */
export function replaceAll(query: string, replacement: string, options: FindOptions): Command {
  return (state, dispatch) => {
    const matches = findAll(state.doc, query, options);
    if (!matches.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const match of [...matches].reverse())
        replaceRange(tr, match.from, match.to, replacementText(replacement, match, options));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}
