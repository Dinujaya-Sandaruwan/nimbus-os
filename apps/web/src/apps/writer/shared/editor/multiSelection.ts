import { Fragment, Slice, type Node as PMNode } from 'prosemirror-model';
import {
  Plugin,
  Selection,
  SelectionRange,
  TextSelection,
  type EditorState,
} from 'prosemirror-state';
import type { Mapping } from 'prosemirror-transform';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { focusKey } from './inactiveSelection';

interface Span {
  from: number;
  to: number;
}

/**
 * A selection of several separate pieces of text, as Word makes with
 * Select Text with Similar Formatting. Formatting and Delete act on every
 * piece; the browser's own selection covers only the first, so the plugin
 * below paints them all.
 */
export class MultiSelection extends Selection {
  constructor(ranges: readonly SelectionRange[]) {
    const first = ranges[0];
    if (!first) throw new RangeError('A multiple selection needs a range');
    super(first.$from, first.$to, [...ranges]);
  }

  /** Several pieces at once, or a plain text selection when there's only one. */
  static create(doc: PMNode, spans: readonly Span[]): Selection | null {
    const kept = spans.filter(({ from, to }) => to > from);
    const [only] = kept;
    if (!only) return null;
    if (kept.length === 1) return TextSelection.create(doc, only.from, only.to);
    return new MultiSelection(
      kept.map(({ from, to }) => new SelectionRange(doc.resolve(from), doc.resolve(to))),
    );
  }

  /** The browser's selection is hidden, the pieces painted instead. */
  override readonly visible = false;

  map(doc: PMNode, mapping: Mapping): Selection {
    const spans = this.ranges.map(({ $from, $to }) => ({
      from: mapping.map($from.pos, 1),
      to: mapping.map($to.pos, -1),
    }));
    return MultiSelection.create(doc, spans) ?? Selection.near(doc.resolve(mapping.map(this.head)));
  }

  eq(other: Selection): boolean {
    return (
      other instanceof MultiSelection &&
      JSON.stringify(other.toJSON()) === JSON.stringify(this.toJSON())
    );
  }

  /** Copies the pieces as paragraphs of their own, each with its paragraph's formatting. */
  override content(): Slice {
    const pieces = this.ranges.map(({ $from, $to }) =>
      $from.parent === $to.parent && $from.parent.isTextblock
        ? $from.parent.copy($from.parent.content.cut($from.parentOffset, $to.parentOffset))
        : null,
    );
    if (pieces.some((piece) => !piece)) return super.content();
    return new Slice(Fragment.from(pieces as PMNode[]), 0, 0);
  }

  override toJSON(): { type: string; ranges: [number, number][] } {
    return { type: 'multi', ranges: this.ranges.map(({ $from, $to }) => [$from.pos, $to.pos]) };
  }

  static override fromJSON(doc: PMNode, json: { ranges: [number, number][] }): Selection {
    const spans = json.ranges.map(([from, to]) => ({ from, to }));
    return MultiSelection.create(doc, spans) ?? Selection.atStart(doc);
  }
}

Selection.jsonID('multi', MultiSelection);

/** Paints each piece of a multiple selection, grey while a dialog or pane has the keyboard. */
function paintRanges(state: EditorState): DecorationSet | null {
  const { selection } = state;
  if (!(selection instanceof MultiSelection)) return null;
  const className = focusKey.getState(state) ? 'w-multi-selection' : 'w-inactive-selection';
  return DecorationSet.create(
    state.doc,
    selection.ranges.map(({ $from, $to }) =>
      Decoration.inline($from.pos, $to.pos, { class: className }),
    ),
  );
}

export function multiSelectionPlugin(): Plugin {
  return new Plugin({ props: { decorations: paintRanges } });
}
