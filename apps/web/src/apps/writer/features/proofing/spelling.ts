import type { EditorState } from 'prosemirror-state';
import { Plugin, PluginKey, Selection, TextSelection, type Command } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';

import { docAttrs } from '../../shared/model/document';

import { checksAsYouType, isAccepted, onAcceptedChange } from './personal';
import { spellerFor, type Speller } from './speller';
import { findWords, type WordRange } from './words';

import './spelling.css';

/** How long typing has to pause before the words are looked at. */
const PAUSE_MS = 350;

export const spellingKey = new PluginKey<DecorationSet>('writerSpelling');

const underline = (range: WordRange) =>
  Decoration.inline(range.from, range.to, { class: 'w-misspelled' }, { word: range.word });

/** The language a document is checked in. */
export const languageOf = (state: EditorState): string => docAttrs(state.doc).settings.lang;

/** The words to underline: not the one still being typed, whose end the caret is at. */
export function misspelledRanges(
  state: EditorState,
  wrong: ReadonlySet<string>,
  words: readonly WordRange[] = findWords(state.doc),
): WordRange[] {
  const { empty, head } = state.selection;
  return words.filter(
    (range) =>
      wrong.has(range.word) &&
      !isAccepted(range.word) &&
      !(empty && range.from < head && head === range.to),
  );
}

const sameRanges = (set: DecorationSet, ranges: readonly WordRange[]) => {
  const shown = set.find();
  return (
    shown.length === ranges.length &&
    ranges.every((range, i) => shown[i]?.from === range.from && shown[i].to === range.to)
  );
};

/** Re-reads the words a moment after each change, on a worker, and underlines the wrong ones. */
class Checker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private readonly unlisten: () => void;

  constructor(
    private view: EditorView,
    private readonly speller: (lang: string) => Speller | null,
  ) {
    this.unlisten = onAcceptedChange(() => this.schedule(0));
    this.schedule(0);
  }

  update(view: EditorView, previous: EditorState) {
    this.view = view;
    const { state } = view;
    if (state.doc !== previous.doc || !state.selection.eq(previous.selection)) {
      this.schedule(PAUSE_MS);
    }
  }

  destroy() {
    this.destroyed = true;
    this.unlisten();
    if (this.timer !== null) clearTimeout(this.timer);
  }

  private schedule(delay: number) {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, delay);
  }

  private show(ranges: readonly WordRange[]) {
    const { state } = this.view;
    const current = spellingKey.getState(state) ?? DecorationSet.empty;
    if (sameRanges(current, ranges)) return;
    const next = DecorationSet.create(state.doc, ranges.map(underline));
    this.view.dispatch(state.tr.setMeta(spellingKey, next).setMeta('addToHistory', false));
  }

  private async run() {
    if (this.destroyed) return;
    if (this.view.composing) {
      this.schedule(PAUSE_MS);
      return;
    }
    const { state } = this.view;
    const speller = checksAsYouType() ? this.speller(languageOf(state)) : null;
    if (!speller) {
      this.show([]);
      return;
    }
    const words = findWords(state.doc);
    let wrong: Set<string>;
    try {
      wrong = await speller.check(words.map((range) => range.word));
    } catch {
      // No dictionary, no squiggles: the document is still there to write in.
      return;
    }
    // Closed, or typed over meanwhile: the words found are out of date.
    if (this.view.isDestroyed || this.view.state.doc !== state.doc) return;
    this.show(misspelledRanges(this.view.state, wrong, words));
  }
}

/** Underlines misspelled words as they're typed, as Word's red squiggles do. */
export function spellingPlugin(speller: (lang: string) => Speller | null = spellerFor): Plugin {
  return new Plugin<DecorationSet>({
    key: spellingKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, set) =>
        (tr.getMeta(spellingKey) as DecorationSet | undefined) ?? set.map(tr.mapping, tr.doc),
    },
    props: {
      decorations(state) {
        return spellingKey.getState(state);
      },
    },
    view: (view) => new Checker(view, speller),
  });
}

/** The underlined word the caret or selection is on, if any. */
export function misspellingAt(state: EditorState): WordRange | null {
  const set = spellingKey.getState(state);
  if (!set) return null;
  const { from, to } = state.selection;
  const [found] = set.find(from, to);
  if (!found || found.from > from || found.to < to) return null;
  return { from: found.from, to: found.to, word: state.doc.textBetween(found.from, found.to) };
}

/** Replaces a word with its correction, keeping the formatting it had. */
export const replaceWord =
  (range: Pick<WordRange, 'from' | 'to'>, text: string): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.insertText(text, range.from, range.to).scrollIntoView());
    return true;
  };

/** Replaces every copy of a word, as the pane's Change All does. */
export const replaceEveryWord =
  (word: string, text: string): Command =>
  (state, dispatch) => {
    const copies = findWords(state.doc).filter((range) => range.word === word);
    if (!copies.length) return false;
    if (dispatch) {
      const { tr } = state;
      for (const range of copies.reverse()) tr.insertText(text, range.from, range.to);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Selects a word and shows it, leaving the keyboard where it is. */
/** Leaves the caret by the last word looked at, once the check is over. */
export const caretAfterCheck =
  (at: number): Command =>
  (state, dispatch) => {
    const pos = Math.min(at, state.doc.content.size);
    dispatch?.(
      state.tr
        .setSelection(Selection.near(state.doc.resolve(pos), -1))
        .scrollIntoView()
        .setMeta('addToHistory', false),
    );
    return true;
  };

export const selectWord =
  (range: Pick<WordRange, 'from' | 'to'>): Command =>
  (state, dispatch) => {
    dispatch?.(
      state.tr
        .setSelection(TextSelection.create(state.doc, range.from, range.to))
        .scrollIntoView()
        .setMeta('addToHistory', false),
    );
    return true;
  };
