import { Fragment, type Node as PMNode } from 'prosemirror-model';
import type { EditorState } from 'prosemirror-state';

import { countText, type Counts } from '../../shared/editor/count';
import { pageAt, pageCount } from '../../shared/editor/pages';
import { schema } from '../../shared/model/schema';

export const WORD_COUNT_DIALOG = 'wordCount';

const EMPTY: Counts = { words: 0, characters: 0, charactersWithSpaces: 0, paragraphs: 0 };

const add = (a: Counts, b: Counts, sign = 1): Counts => ({
  words: a.words + sign * b.words,
  characters: a.characters + sign * b.characters,
  charactersWithSpaces: a.charactersWithSpaces + sign * b.charactersWithSpaces,
  paragraphs: a.paragraphs + sign * b.paragraphs,
});

/** A footnote's or endnote's paragraphs as a document of their own, to count. */
function noteDoc(note: PMNode): PMNode | null {
  try {
    const json = note.attrs.content as unknown;
    const content = Array.isArray(json) ? Fragment.fromJSON(schema, json) : Fragment.empty;
    return schema.nodes.doc.create(null, content);
  } catch {
    return null;
  }
}

/**
 * What Review ▸ Word Count reports between two positions. Word leaves the
 * text in text boxes, footnotes and endnotes out unless asked to count it.
 */
export function wordCount(doc: PMNode, from: number, to: number, extras: boolean): Counts {
  let counts = countText(doc, from, to);
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.type === schema.nodes.text_box) {
      if (!extras) {
        const end = pos + node.nodeSize;
        counts = add(counts, countText(doc, Math.max(from, pos), Math.min(to, end)), -1);
      }
      return false;
    }
    if (extras && node.type === schema.nodes.footnote) {
      const note = noteDoc(node);
      if (note) counts = add(counts, countText(note));
    }
    return true;
  });
  return counts;
}

/** The selection's ranges, or the whole document when nothing is selected. */
export function countedRanges(state: EditorState): { from: number; to: number }[] {
  const { selection, doc } = state;
  if (selection.empty) return [{ from: 0, to: doc.content.size }];
  return selection.ranges.map(({ $from, $to }) => ({ from: $from.pos, to: $to.pos }));
}

/** Word Count for the selection, or the document when nothing is selected. */
export function selectionCounts(state: EditorState, extras: boolean): Counts {
  return countedRanges(state).reduce(
    (sum, { from, to }) => add(sum, wordCount(state.doc, from, to, extras)),
    EMPTY,
  );
}

/** How many pages the selection runs across, or the document has. */
export function countedPages(state: EditorState): number {
  const { selection } = state;
  if (selection.empty) return pageCount(state);
  return pageAt(state, selection.to) - pageAt(state, selection.from) + 1;
}

/** A piece of text's box on screen, as far as counting lines goes. */
export interface LineBox {
  top: number;
  bottom: number;
}

/**
 * How many lines some text's boxes sit on. Boxes that share most of their
 * height are on one line, however their fonts differ.
 */
export function countLines(boxes: readonly LineBox[]): number {
  const sorted = boxes.filter((box) => box.bottom > box.top).sort((a, b) => a.top - b.top);
  let lines = 0;
  let bottom = -Infinity;
  for (const box of sorted) {
    const middle = (box.top + box.bottom) / 2;
    if (middle < bottom) {
      bottom = Math.max(bottom, box.bottom);
    } else {
      lines += 1;
      bottom = box.bottom;
    }
  }
  return lines;
}
