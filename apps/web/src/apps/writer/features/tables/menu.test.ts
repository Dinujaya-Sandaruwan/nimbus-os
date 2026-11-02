import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it, vi } from 'vitest';

import type { MenuAction, MenuEntry } from '@/shell/menu/types';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { insertTable } from './insertTable';
import { tableMenu } from './menu';

function withTable(): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [schema.nodes.paragraph.create({ style: 'Normal' })]);
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1) });
  let next = state;
  insertTable(2, 2, { kind: 'window' })(state, (tr) => (next = state.apply(tr)));
  return next;
}

const find = (entries: MenuEntry[], label: string): MenuAction | undefined => {
  for (const entry of entries) {
    if (entry.type === 'separator' || entry.type === 'header') continue;
    if (entry.label === label) return entry;
    const inner = entry.submenu && find(entry.submenu, label);
    if (inner) return inner;
  }
  return undefined;
};

const rows = (state: EditorState) => {
  let count = 0;
  state.doc.descendants((node) => {
    if (node.type.name === 'table_row') count++;
  });
  return count;
};

describe('tableMenu', () => {
  it('offers nothing outside a table', () => {
    const blank = createDocument({ locale: 'en-US' });
    const run = vi.fn();
    expect(tableMenu(EditorState.create({ doc: blank }), run)).toEqual([]);
  });

  it('inserts rows and leaves merging for more than one cell', () => {
    let state = withTable();
    const menu = tableMenu(state, (command) => {
      command(state, (tr) => (state = state.apply(tr)));
    });
    expect(find(menu, 'Merge Cells')?.disabled).toBe(true);
    expect(find(menu, 'Insert Rows Below')?.disabled).toBe(false);
    const before = rows(state);
    find(menu, 'Insert Rows Below')?.onSelect?.();
    expect(rows(state)).toBe(before + 1);
  });
});
