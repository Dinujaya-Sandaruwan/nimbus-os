import type { Command } from 'prosemirror-state';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  addBookmark,
  bookmarkAtCursor,
  bookmarkList,
  deleteBookmark,
  goToBookmark,
  validBookmarkName,
} from './bookmark';

function stateAt(from: number) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, [
      schema.text('one '),
      schema.nodes.bookmark.create({ name: 'Zed' }),
      schema.text('two'),
    ]),
    schema.nodes.paragraph.create({ style: 'Normal' }, [
      schema.nodes.bookmark.create({ name: '_Toc1' }),
      schema.text('three'),
    ]),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from) });
}

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

const names = (state: EditorState, sort: 'name' | 'location' = 'location', hidden = true) =>
  bookmarkList(state.doc, sort, hidden).map((entry) => entry.name);

describe('bookmarks', () => {
  it('takes names as Word does', () => {
    expect(validBookmarkName('Intro_2')).toBe(true);
    expect(validBookmarkName('2nd')).toBe(false);
    expect(validBookmarkName('has space')).toBe(false);
    expect(validBookmarkName('a'.repeat(41))).toBe(false);
  });

  it('lists by name or location, hiding hidden ones unless asked', () => {
    const state = apply(stateAt(2), addBookmark('Alpha'));
    expect(state && names(state)).toEqual(['Alpha', 'Zed', '_Toc1']);
    expect(state && names(state, 'name', false)).toEqual(['Alpha', 'Zed']);
  });

  it('moves a bookmark added again, and deletes one', () => {
    const moved = apply(stateAt(12), addBookmark('Zed'));
    expect(moved && names(moved)).toEqual(['_Toc1', 'Zed']);
    const gone = moved && apply(moved, deleteBookmark('Zed'));
    expect(gone && names(gone)).toEqual(['_Toc1']);
    expect(gone?.doc.textContent).toBe('one twothree');
  });

  it('goes to a bookmark and knows the one at the cursor', () => {
    const state = apply(stateAt(1), goToBookmark('Zed'));
    expect(state?.selection.from).toBe(6);
    expect(state && bookmarkAtCursor(state.doc, state.selection.from)).toBe('Zed');
    expect(apply(stateAt(1), goToBookmark('Nope'))).toBeNull();
  });
});
