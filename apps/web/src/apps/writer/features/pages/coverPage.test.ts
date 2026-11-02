import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import { readDocx } from '../docx/read/docx';
import { writeDocx } from '../docx/write/docx';

import { COVER_PAGES, insertCoverPage } from './coverPage';

const stateOf = () =>
  EditorState.create({
    doc: schema.nodes.doc.create(
      {
        ...createDocument().attrs,
        properties: { title: 'Annual report', creator: 'Ada' },
      },
      schema.nodes.paragraph.create(null, schema.text('Body')),
    ),
  });

describe('cover pages', () => {
  it.each(COVER_PAGES.map((page) => page.id))('%s goes first, before a page break', (id) => {
    const state = stateOf();
    let next = state;
    insertCoverPage(id)(state, (tr) => (next = state.apply(tr)));
    const { doc, selection } = next;
    expect(doc.child(0).textContent).toBe('Annual report');
    expect(doc.child(0).attrs.style).toBe('Title');
    expect(doc.textBetween(selection.from, selection.to)).toBe('Annual report');
    expect(doc.child(doc.childCount - 2).type).toBe(schema.nodes.page_break);
    expect(doc.lastChild?.textContent).toBe('Body');
    expect(readDocx(writeDocx(doc)).textContent).toBe(doc.textContent);
  });
});
