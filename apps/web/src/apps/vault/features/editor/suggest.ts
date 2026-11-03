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
import { extractFacts, type NoteHeading } from '../../shared/markdown/facts';
import { folderOf, noteTitle, quietPath, stripNote } from '../../shared/resolve';

import {
  completeLink,
  linkHeadingQueryAt,
  linkQueryAt,
  tagQueryAt,
  type LinkQuery,
} from './editing';
import { editorEnv, type EditorEnv } from './env';
import { inLiteralText } from './linkBrackets';

const MAX_SUGGESTIONS = 8;
const MAX_HEADINGS = 30;

type QueryAt = (text: string, caret: number) => LinkQuery | null;

/** The notes a [[link being typed could mean, best match first. A slash means by its path. */
export function suggestNotes(query: string, notes: readonly string[]): string[] {
  const scored: { rel: string; score: number }[] = [];
  const nameOf = query.includes('/') ? stripNote : noteTitle;
  for (const rel of notes) {
    const match = fuzzyMatch(query, nameOf(rel));
    if (match) scored.push({ rel, score: match.score });
  }
  scored.sort((a, b) => b.score - a.score || a.rel.localeCompare(b.rel));
  return scored.slice(0, MAX_SUGGESTIONS).map(({ rel }) => rel);
}

/** How many notes go by each title, as a link is only as exact as it needs to be. */
export function titleCounts(notes: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const rel of notes) {
    const key = noteTitle(rel).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * What to write in a link to `rel`: its title, or if another note shares it, its whole
 * path, from the root's `/` when it has no folder as a bare name could mean either.
 */
export function linkTargetFor(rel: string, counts: ReadonlyMap<string, number>): string {
  if ((counts.get(noteTitle(rel).toLowerCase()) ?? 0) < 2) return noteTitle(rel);
  return folderOf(rel) ? stripNote(rel) : `/${stripNote(rel)}`;
}

/** The folder shown beside a note: its nearest two, which are what tell it apart. */
export function folderLabel(rel: string, counts: ReadonlyMap<string, number>): string {
  const folder = folderOf(rel);
  if (!folder) return (counts.get(noteTitle(rel).toLowerCase()) ?? 0) < 2 ? '' : 'Vault root';
  const parts = folder.split('/');
  return quietPath(parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : folder);
}

/** The headings of a note, in the order they're written, that a link being typed could mean. */
export function suggestHeadings(query: string, headings: readonly NoteHeading[]): NoteHeading[] {
  if (!query) return headings.slice(0, MAX_HEADINGS);
  const scored: { heading: NoteHeading; score: number }[] = [];
  for (const heading of headings) {
    const match = fuzzyMatch(query, heading.text);
    if (match) scored.push({ heading, score: match.score });
  }
  scored.sort((a, b) => b.score - a.score || a.heading.line - b.heading.line);
  return scored.slice(0, MAX_HEADINGS).map(({ heading }) => heading);
}

/** The vault's tags that one being typed could mean, best match first, then the most used. */
export function suggestTags(
  query: string,
  facts: ReadonlyMap<string, { tags: readonly string[] }>,
): { tag: string; count: number }[] {
  const counts = new Map<string, { tag: string; count: number }>();
  for (const { tags } of facts.values()) {
    for (const tag of tags) {
      // "Work" and "work" are the same tag, spelled as first seen.
      const key = tag.toLowerCase();
      const known = counts.get(key);
      if (known) known.count++;
      else counts.set(key, { tag, count: 1 });
    }
  }
  const scored: { tag: string; count: number; score: number }[] = [];
  for (const entry of counts.values()) {
    const match = fuzzyMatch(query, entry.tag);
    if (match) scored.push({ ...entry, score: match.score });
  }
  scored.sort((a, b) => b.score - a.score || b.count - a.count || a.tag.localeCompare(b.tag));
  return scored.slice(0, MAX_SUGGESTIONS).map(({ tag, count }) => ({ tag, count }));
}

/** A heading as a link can spell it: these would end the link or start another part of it. */
export const headingAsTarget = (text: string) =>
  text
    .replace(/[#|^[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Puts `name` in the link at the caret, closing it once. */
const finishWith =
  (queryAt: QueryAt, name: string) => (view: EditorView, completion: Completion) => {
    const { state } = view;
    const { head } = state.selection.main;
    const line = state.doc.lineAt(head);
    const caret = head - line.from;
    const query = queryAt(line.text, caret);
    if (!query) return;
    const edit = completeLink(line.text, query, caret, name);
    view.dispatch({
      changes: { from: line.from + edit.from, to: line.from + edit.to, insert: edit.text },
      selection: { anchor: line.from + edit.select.start },
      annotations: pickedCompletion.of(completion),
      userEvent: 'input.complete',
      scrollIntoView: true,
    });
  };

function headingsIn(env: EditorEnv, target: string, doc: string): readonly NoteHeading[] {
  // The note being written has moved on from what the index last read of it.
  const rel = target ? env.resolve(target) : env.rel;
  if (rel === env.rel) return extractFacts(doc).headings;
  return rel ? (env.index.getSnapshot().facts.get(rel)?.headings ?? []) : [];
}

export function wikilinkSource(context: CompletionContext): CompletionResult | null {
  const env = context.state.facet(editorEnv).current;
  if (!env) return null;
  if (inLiteralText(context.state, context.pos)) return null;
  const line = context.state.doc.lineAt(context.pos);
  const heading = linkHeadingQueryAt(line.text, context.pos - line.from);
  if (heading) {
    const headings = headingsIn(env, heading.target, context.state.doc.toString());
    return {
      from: line.from + heading.from,
      filter: false,
      options: suggestHeadings(heading.query, headings).map(({ text, level }) => ({
        label: text,
        detail: `H${level}`,
        apply: finishWith(linkHeadingQueryAt, headingAsTarget(text)),
      })),
    };
  }
  const query = linkQueryAt(line.text, context.pos - line.from);
  if (!query) return null;
  const counts = titleCounts(env.notes);
  return {
    from: line.from + query.from,
    // Our own fuzzy order, asked again for every letter typed.
    filter: false,
    options: suggestNotes(query.query, env.notes).map((rel) => ({
      label: noteTitle(rel),
      detail: folderLabel(rel, counts),
      apply: finishWith(linkQueryAt, linkTargetFor(rel, counts)),
    })),
  };
}

export function tagSource(context: CompletionContext): CompletionResult | null {
  const env = context.state.facet(editorEnv).current;
  if (!env || inLiteralText(context.state, context.pos)) return null;
  const line = context.state.doc.lineAt(context.pos);
  const query = tagQueryAt(line.text, context.pos - line.from);
  if (!query) return null;
  return {
    from: line.from + query.from,
    filter: false,
    options: suggestTags(query.query, env.index.getSnapshot().facts).map(({ tag, count }) => ({
      label: `#${tag}`,
      detail: String(count),
      // With a space, to carry straight on writing as Obsidian does.
      apply: `#${tag} `,
    })),
  };
}

/** Suggestions after [[, [[Note# and #. Escape closes them without reaching the window around the editor. */
export const linkSuggestions: Extension = [
  autocompletion({
    override: [wikilinkSource, tagSource],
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
