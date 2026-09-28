import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { findNext, replaceAll, replaceNext } from './replace';
import { FIND_DEFAULTS } from './search';

function stateOf(texts: string[], from = 1, to = from) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(
    blank.attrs,
    texts.map((text) =>
      schema.nodes.paragraph.create(
        { style: 'Normal' },
        schema.text(text, text.startsWith('*') ? [schema.marks.bold.create()] : []),
      ),
    ),
  );
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

const texts = (doc: PMNode) => {
  const out: string[] = [];
  doc.forEach((node) => out.push(node.textContent));
  return out;
};

const selected = (state: EditorState) =>
  state.doc.textBetween(state.selection.from, state.selection.to);

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

describe('findNext', () => {
  it('selects the next match after the selection, round the document', () => {
    const state = stateOf(['one two one', 'two'], 5);
    const { tr } = findNext(state, 'two', FIND_DEFAULTS);
    const next = state.apply(tr ?? state.tr);
    expect(next.selection.from).toBe(5);
    const again = next.apply(findNext(next, 'two', FIND_DEFAULTS).tr ?? next.tr);
    expect(again.selection.from).toBe(14);
    const round = again.apply(findNext(again, 'two', FIND_DEFAULTS).tr ?? again.tr);
    expect(round.selection.from).toBe(5);
    expect(findNext(state, 'three', FIND_DEFAULTS).result).toBe('none');
  });

  it('goes up the document with Find Previous', () => {
    const state = stateOf(['a x a x'], 7);
    const { tr } = findNext(state, 'x', FIND_DEFAULTS, true);
    expect(state.apply(tr ?? state.tr).selection.from).toBe(3);
  });

  it('stops at the end searching down only, and at the start searching up', () => {
    const state = stateOf(['x a x a'], 6);
    expect(findNext(state, 'x', FIND_DEFAULTS, false, false).result).toBe('end');
    expect(findNext(state, 'x', FIND_DEFAULTS, true, false).result).toBe('found');
    expect(findNext(stateOf(['a x'], 1), 'x', FIND_DEFAULTS, true, false).result).toBe('end');
    expect(findNext(state, 'zzz', FIND_DEFAULTS, false, false).result).toBe('none');
  });
});

describe('replaceNext', () => {
  it('finds first, then replaces the selected match and selects the next', () => {
    const state = stateOf(['cat cat'], 1);
    const found = replaceNext(state, 'cat', 'dog', FIND_DEFAULTS);
    expect(found.result).toBe('found');
    const first = state.apply(found.tr ?? state.tr);
    const replaced = replaceNext(first, 'cat', 'dog', FIND_DEFAULTS);
    expect(replaced.result).toBe('replaced');
    const next = first.apply(replaced.tr ?? first.tr);
    expect(texts(next.doc)).toEqual(['dog cat']);
    expect(selected(next)).toBe('cat');
  });

  it('leaves the cursor after the last replacement searching down only', () => {
    const state = stateOf(['cat cat'], 5, 8);
    const { tr } = replaceNext(state, 'cat', 'dog', FIND_DEFAULTS, false, false);
    const next = state.apply(tr ?? state.tr);
    expect(texts(next.doc)).toEqual(['cat dog']);
    expect(next.selection.empty && next.selection.from).toBe(8);
  });
});

describe('replaceAll', () => {
  it('replaces every match, in the formatting of what it replaces', () => {
    const next = run(stateOf(['*bold x', 'x x']), replaceAll('x', 'why', FIND_DEFAULTS));
    expect(texts(next.doc)).toEqual(['*bold why', 'why why']);
    expect(next.doc.firstChild?.lastChild?.marks.map((mark) => mark.type.name)).toEqual(['bold']);
  });

  it('puts in tabs and paragraphs, and joins paragraphs a match runs across', () => {
    const split = run(stateOf(['a;b']), replaceAll(';', '^t^p', FIND_DEFAULTS));
    expect(texts(split.doc)).toEqual(['a\t', 'b']);
    const joined = run(stateOf(['one', 'two']), replaceAll('^p', ' ', FIND_DEFAULTS));
    expect(texts(joined.doc)).toEqual(['one two ']);
  });

  it('swaps wildcard groups', () => {
    const next = run(
      stateOf(['Smith, John']),
      replaceAll('(<*>), (<*>)', '\\2 \\1', { ...FIND_DEFAULTS, wildcards: true }),
    );
    expect(texts(next.doc)).toEqual(['John Smith']);
  });

  it('does nothing when nothing matches', () => {
    expect(replaceAll('zzz', 'y', FIND_DEFAULTS)(stateOf(['abc']))).toBe(false);
  });
});
