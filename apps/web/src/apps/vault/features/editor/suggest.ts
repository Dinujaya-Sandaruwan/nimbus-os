import {
  acceptCompletion,
  autocompletion,
  closeCompletion,
  moveCompletionSelection,
  pickedCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { Prec, type Extension } from '@codemirror/state';
import { keymap, tooltips, type EditorView } from '@codemirror/view';

import { fuzzyMatch } from '../../shared/fuzzy';
import { folderOf, noteTitle } from '../../shared/resolve';

import { completeLink, linkQueryAt } from './editing';
import { editorEnv } from './env';

const MAX_SUGGESTIONS = 8;

/** The notes a [[link being typed could mean, best match first. */
export function suggestNotes(query: string, notes: readonly string[]): string[] {
  const scored: { rel: string; score: number }[] = [];
  for (const rel of notes) {
    const match = fuzzyMatch(query, noteTitle(rel));
    if (match) scored.push({ rel, score: match.score });
  }
  scored.sort((a, b) => b.score - a.score || a.rel.localeCompare(b.rel));
  return scored.slice(0, MAX_SUGGESTIONS).map(({ rel }) => rel);
}

function finishLink(view: EditorView, completion: Completion) {
  const { state } = view;
  const { head } = state.selection.main;
  const line = state.doc.lineAt(head);
  const caret = head - line.from;
  const query = linkQueryAt(line.text, caret);
  if (!query) return;
  const edit = completeLink(line.text, query, caret, completion.label);
  view.dispatch({
    changes: { from: line.from + edit.from, to: line.from + edit.to, insert: edit.text },
    selection: { anchor: line.from + edit.select.start },
    annotations: pickedCompletion.of(completion),
    userEvent: 'input.complete',
    scrollIntoView: true,
  });
}

export function wikilinkSource(context: CompletionContext): CompletionResult | null {
  const env = context.state.facet(editorEnv).current;
  if (!env) return null;
  const line = context.state.doc.lineAt(context.pos);
  const query = linkQueryAt(line.text, context.pos - line.from);
  if (!query) return null;
  return {
    from: line.from + query.from,
    // Our own fuzzy order, asked again for every letter typed.
    filter: false,
    options: suggestNotes(query.query, env.notes).map((rel) => ({
      label: noteTitle(rel),
      detail: folderOf(rel),
      apply: finishLink,
    })),
  };
}

/** Suggestions after [[. Escape closes them without reaching the window around the editor. */
export const linkSuggestions: Extension = [
  autocompletion({
    override: [wikilinkSource],
    icons: false,
    defaultKeymap: false,
    tooltipClass: () => 'cm-vSuggest',
  }),
  Prec.highest(
    keymap.of([
      { key: 'ArrowDown', run: moveCompletionSelection(true) },
      { key: 'ArrowUp', run: moveCompletionSelection(false) },
      { key: 'PageDown', run: moveCompletionSelection(true, 'page') },
      { key: 'PageUp', run: moveCompletionSelection(false, 'page') },
      { key: 'Enter', run: acceptCompletion },
      { key: 'Tab', run: acceptCompletion },
      { key: 'Escape', run: closeCompletion, stopPropagation: true },
    ]),
  ),
  // Inside the window, as a desktop window may be moved or scaled, and never over its edge.
  tooltips({
    position: 'absolute',
    tooltipSpace: (view) => view.dom.getBoundingClientRect(),
  }),
];
