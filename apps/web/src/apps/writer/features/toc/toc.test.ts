import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

import {
  DEFAULT_TOC,
  insertToc,
  NO_ENTRIES,
  removeToc,
  TOC_PRESETS,
  tocHeadings,
  tocInstr,
  tocOptions,
  tocsIn,
  updateToc,
} from './toc';

const para = (style: string, text: string) =>
  schema.nodes.paragraph.create({ style }, text ? schema.text(text) : null);

function stateOf(blocks: PMNode[], cursor = 1) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, blocks);
  const state = EditorState.create({ doc });
  return state.apply(state.tr.setSelection(TextSelection.create(doc, cursor)));
}

function run(state: EditorState, command: Command) {
  let next = state;
  const done = command(state, (tr) => (next = state.apply(tr)));
  return { done, state: next };
}

const document = () =>
  stateOf([
    para('Normal', ''),
    para('Heading1', 'Intro'),
    para('Normal', 'Body'),
    para('Heading2', 'Detail'),
    para('Heading4', 'Too deep'),
  ]);

/** Each paragraph of the first table of contents, as style and text. */
const lines = (state: EditorState) => {
  const toc = tocsIn(state.doc)[0]?.node;
  const found: string[] = [];
  toc?.forEach((child) => found.push(`${child.attrs.style}: ${child.textContent}`));
  return found;
};

describe('tocInstr and tocOptions', () => {
  it('writes Word’s field code and reads the options back', () => {
    expect(tocInstr(DEFAULT_TOC)).toBe('TOC \\o "1-3" \\h \\z \\u');
    const options = { ...DEFAULT_TOC, levels: 2, links: false, rightAlign: false };
    const instr = tocInstr(options);
    expect(instr).toBe('TOC \\o "1-2" \\z \\u \\p " "');
    const toc = schema.nodes.toc.create({ instr }, para('TOC1', 'x'));
    expect(tocOptions(toc)).toEqual(options);
    expect(
      tocOptions(
        schema.nodes.toc.create(
          { instr: tocInstr({ ...DEFAULT_TOC, pageNumbers: false }) },
          para('TOC1', 'x'),
        ),
      ).pageNumbers,
    ).toBe(false);
  });
});

describe('tocHeadings', () => {
  it('lists headings with text down to the levels asked for', () => {
    expect(tocHeadings(document().doc, 3).map((h) => [h.level, h.text])).toEqual([
      [1, 'Intro'],
      [2, 'Detail'],
    ]);
    expect(tocHeadings(document().doc, 4)).toHaveLength(3);
  });
});

describe('insertToc', () => {
  it('puts in a titled table whose entries link to bookmarked headings', () => {
    const { done, state } = run(document(), insertToc(TOC_PRESETS[0]!));
    expect(done).toBe(true);
    expect(lines(state)).toEqual(['TOCHeading: Contents', 'TOC1: Intro\t1', 'TOC2: Detail\t1']);
    const entry = tocsIn(state.doc)[0]!.node.child(1);
    const anchor = entry.firstChild!.marks[0]!.attrs.anchor as string;
    expect(anchor).toMatch(/^_Toc\d{9}$/);
    let bookmarked = '';
    state.doc.descendants((node, pos) => {
      if (node.type === schema.nodes.bookmark && node.attrs.name === anchor)
        bookmarked = state.doc.resolve(pos).parent.textContent;
    });
    expect(bookmarked).toBe('Intro');
    expect((entry.attrs.props as ParaProps).tabs).toEqual([
      { pos: 468, align: 'right', leader: 'dot' },
    ]);
  });

  it('replaces the table there is, keeping its title when the dialog makes it', () => {
    let { state } = run(document(), insertToc(TOC_PRESETS[1]!));
    ({ state } = run(state, insertToc(null, { ...DEFAULT_TOC, levels: 4, pageNumbers: false })));
    expect(tocsIn(state.doc)).toHaveLength(1);
    expect(lines(state)).toEqual([
      'TOCHeading: Table of Contents',
      'TOC1: Intro',
      'TOC2: Detail',
      'TOC4: Too deep',
    ]);
  });

  it('says so when there are no headings, and a manual table has none to update', () => {
    const plain = stateOf([para('Normal', 'Just text')]);
    expect(lines(run(plain, insertToc(null)).state)).toEqual([`Normal: ${NO_ENTRIES}`]);
    const manual = run(plain, insertToc(TOC_PRESETS[2]!)).state;
    expect(lines(manual)[1]).toBe('TOC1: Type chapter title (level 1)\t1');
    expect(run(manual, updateToc(false)).done).toBe(false);
  });

  it('splits the paragraph the cursor is in', () => {
    const state = stateOf([para('Normal', 'Before after')], 7);
    const next = run(state, insertToc(null)).state;
    expect(next.doc.child(0).textContent).toBe('Before');
    expect(next.doc.child(1).type).toBe(schema.nodes.toc);
    expect(next.doc.child(2).textContent).toBe(' after');
  });
});

describe('updateToc', () => {
  it('lists headings added since, or only renumbers, keeping entries edited by hand', () => {
    let { state } = run(document(), insertToc(TOC_PRESETS[0]!));
    // Edit the first entry's text, and add a heading at the end.
    const toc = tocsIn(state.doc)[0]!;
    const entryStart = toc.pos + 1 + toc.node.child(0).nodeSize + 1;
    state = state.apply(state.tr.insertText('My ', entryStart));
    state = state.apply(state.tr.insert(state.doc.content.size, para('Heading1', 'Outro')));
    expect(lines(run(state, updateToc(true)).state)[1]).toBe('TOC1: My Intro\t1');
    expect(lines(run(state, updateToc(false)).state)).toEqual([
      'TOCHeading: Contents',
      'TOC1: Intro\t1',
      'TOC2: Detail\t1',
      'TOC1: Outro\t1',
    ]);
  });
});

describe('removeToc', () => {
  it('takes the table out', () => {
    const { state } = run(document(), insertToc(TOC_PRESETS[0]!));
    const next = run(state, removeToc).state;
    expect(tocsIn(next.doc)).toHaveLength(0);
    expect(run(next, removeToc).done).toBe(false);
  });
});
