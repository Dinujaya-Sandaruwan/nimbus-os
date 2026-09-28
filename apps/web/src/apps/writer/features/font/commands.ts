import type { Command } from 'prosemirror-state';

import { updateRun } from '../../shared/editor/format';
import { schema } from '../../shared/model/schema';

/** The sizes in Word's font size box, which Grow and Shrink Font step through. */
export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
export const MIN_SIZE = 1;
export const MAX_SIZE = 1638;

/** The next size up: through the list, a point at a time below 8 and ten above 72. */
export function growSize(size: number): number {
  if (size < 8) return Math.min(8, Math.floor(size) + 1);
  const next = FONT_SIZES.find((candidate) => candidate > size);
  return next ?? Math.min(MAX_SIZE, Math.floor(size / 10) * 10 + 10);
}

export function shrinkSize(size: number): number {
  if (size <= 8) return Math.max(MIN_SIZE, Math.ceil(size) - 1);
  if (size > 80) return Math.ceil(size / 10) * 10 - 10;
  return FONT_SIZES.findLast((candidate) => candidate < size) ?? 8;
}

const clampSize = (size: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, size));

export const growFont = updateRun((run) => ({ size: growSize(run.size ?? 11) }));
export const shrinkFont = updateRun((run) => ({ size: shrinkSize(run.size ?? 11) }));
/** Ctrl+] and Ctrl+[: a point at a time. */
export const growFontPoint = updateRun((run) => ({
  size: clampSize(Math.floor(run.size ?? 11) + 1),
}));
export const shrinkFontPoint = updateRun((run) => ({
  size: clampSize(Math.ceil(run.size ?? 11) - 1),
}));

export type CaseKind = 'sentence' | 'lower' | 'upper' | 'title' | 'toggle';

const isLetter = (char: string) => char.toLowerCase() !== char.toUpperCase();

/**
 * Changes the case of `text`, which follows `before` in its paragraph:
 * a sentence starts after a full stop, question or exclamation mark, and a
 * word after anything that isn't a letter, digit or apostrophe.
 */
export function changeCaseText(text: string, kind: CaseKind, before = ''): string {
  let sentenceStart = !/\S/.test(before) || /[.!?]["'”’)]*\s+$/.test(before);
  let wordStart = !/[\p{L}\p{N}'’]$/u.test(before);
  let out = '';
  for (const char of text) {
    const letter = isLetter(char);
    switch (kind) {
      case 'lower':
        out += char.toLowerCase();
        break;
      case 'upper':
        out += char.toUpperCase();
        break;
      case 'toggle':
        out += char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase();
        break;
      case 'title':
        out += wordStart && letter ? char.toUpperCase() : char.toLowerCase();
        break;
      case 'sentence':
        out += sentenceStart && letter ? char.toUpperCase() : char.toLowerCase();
        break;
    }
    if (letter) sentenceStart = false;
    else if (/[.!?]/.test(char)) sentenceStart = true;
    else if (/\S/.test(char) && !/["'”’)]/.test(char)) sentenceStart = false;
    wordStart = !/[\p{L}\p{N}'’]/u.test(char);
  }
  return out;
}

/** Leaf nodes read as one character, so offsets in the text are offsets in the paragraph. */
const LEAF = '￼';

/** The word around a cursor, as Change Case acts on with nothing selected. */
function wordAround(text: string, offset: number): [number, number] {
  let from = offset;
  let to = offset;
  while (from > 0 && /[\p{L}\p{N}'’]/u.test(text[from - 1] ?? '')) from -= 1;
  while (to < text.length && /[\p{L}\p{N}'’]/u.test(text[to] ?? '')) to += 1;
  return [from, to];
}

export function changeCase(kind: CaseKind): Command {
  return (state, dispatch) => {
    const tr = state.tr;
    let ranges = state.selection.ranges.map(({ $from, $to }) => ({ from: $from.pos, to: $to.pos }));
    const { $from, empty } = state.selection;
    if (empty) {
      const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, LEAF);
      const [from, to] = wordAround(text, $from.parentOffset);
      if (from === to) return false;
      ranges = [{ from: $from.start() + from, to: $from.start() + to }];
    }
    for (const range of ranges) {
      state.doc.nodesBetween(range.from, range.to, (node, pos, parent) => {
        if (!node.isText || !parent) return !node.isInline;
        const from = Math.max(pos, range.from);
        const to = Math.min(pos + node.nodeSize, range.to);
        const $pos = state.doc.resolve(from);
        const before = $pos.parent.textBetween(0, $pos.parentOffset, undefined, LEAF);
        const text = state.doc.textBetween(from, to);
        const next = changeCaseText(text, kind, before);
        if (next !== text)
          tr.replaceWith(tr.mapping.map(from), tr.mapping.map(to), schema.text(next, node.marks));
        return false;
      });
    }
    if (!tr.docChanged) return false;
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}

/** Shift+F3: UPPERCASE, then lowercase, then Capitalize Each Word. */
export const cycleCase: Command = (state, dispatch, view) => {
  const { from, to, empty, $from } = state.selection;
  let text = state.doc.textBetween(from, to);
  if (empty) {
    const all = $from.parent.textBetween(0, $from.parent.content.size, undefined, LEAF);
    const [start, end] = wordAround(all, $from.parentOffset);
    text = all.slice(start, end);
  }
  const kind: CaseKind =
    text === text.toUpperCase() ? 'lower' : text === text.toLowerCase() ? 'title' : 'upper';
  return changeCase(kind)(state, dispatch, view);
};
