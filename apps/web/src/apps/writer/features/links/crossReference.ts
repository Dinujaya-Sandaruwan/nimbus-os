import { TextSelection, type Command } from 'prosemirror-state';

import { bookmarks, markHeading } from '../../shared/editor/bookmarks';
import { pageAt } from '../../shared/editor/pages';
import { schema } from '../../shared/model/schema';

/** The Cross-reference dialog's name in the store. */
export const CROSS_REFERENCE_DIALOG = 'cross-reference';

/** What a cross-reference refers to: a heading, by the position before it, or a bookmark. */
export type RefTarget = { kind: 'heading'; pos: number } | { kind: 'bookmark'; name: string };

/** Insert reference to: the heading's text, its page number, or "above" or "below". */
export type RefShows = 'text' | 'page' | 'position';

export interface CrossReference {
  target: RefTarget;
  shows: RefShows;
  /** Insert as hyperlink: Ctrl+Click goes to what it refers to. */
  hyperlink: boolean;
  /** Include above/below: a page number on the same page reads "above" or "below". */
  aboveBelow: boolean;
}

/** What the dialog offers to insert for each kind of target, as Word words it. */
export const REF_SHOWS: Record<RefTarget['kind'], readonly (readonly [RefShows, string])[]> = {
  heading: [
    ['text', 'Heading text'],
    ['page', 'Page number'],
    ['position', 'Above/below'],
  ],
  bookmark: [
    ['page', 'Page number'],
    ['position', 'Above/below'],
  ],
};

/**
 * Insert ▸ Links ▸ Cross-reference: a REF or PAGEREF field at the cursor,
 * showing what it refers to as it stands now. A heading is bookmarked
 * first, with a hidden `_Ref` bookmark, as Word does.
 */
export function insertCrossReference(ref: CrossReference): Command {
  return (state, dispatch) => {
    const { $from, from } = state.selection;
    if (!$from.parent.inlineContent) return false;
    const heading = ref.target.kind === 'heading' ? state.doc.nodeAt(ref.target.pos) : null;
    const at =
      ref.target.kind === 'heading' ? ref.target.pos : bookmarks(state.doc).get(ref.target.name);
    if (at === undefined || (ref.target.kind === 'heading' && !heading?.isTextblock)) return false;
    if (ref.shows === 'text' && !heading) return false;
    if (!dispatch) return true;

    const tr = state.tr;
    const name =
      ref.target.kind === 'heading' ? markHeading(tr, ref.target.pos, '_Ref') : ref.target.name;
    if (!name) return false;
    const where = at < from ? 'above' : 'below';
    const page = pageAt(state, at);
    const h = ref.hyperlink ? ' \\h' : '';
    const field =
      ref.shows === 'text'
        ? { type: 'REF', instr: `REF ${name}${h}`, result: heading?.textContent.trim() ?? '' }
        : ref.shows === 'position'
          ? { type: 'REF', instr: `REF ${name} \\p${h}`, result: where }
          : {
              type: 'PAGEREF',
              instr: `PAGEREF ${name}${h}${ref.aboveBelow ? ' \\p' : ''}`,
              result: !ref.aboveBelow
                ? String(page)
                : page === pageAt(state, from)
                  ? where
                  : `on page ${page}`,
            };
    const marks = state.storedMarks ?? $from.marks();
    const node = schema.nodes.field.create(
      field,
      null,
      ref.hyperlink ? schema.marks.link.create({ href: '', anchor: name }).addToSet(marks) : marks,
    );
    const pos = tr.mapping.map(from);
    tr.replaceWith(pos, tr.mapping.map(state.selection.to), node);
    tr.setSelection(TextSelection.create(tr.doc, pos + 1)).setStoredMarks(marks);
    dispatch(tr.scrollIntoView());
    return true;
  };
}
