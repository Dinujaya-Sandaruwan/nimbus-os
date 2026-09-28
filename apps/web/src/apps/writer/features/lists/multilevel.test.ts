import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { selectionList } from '../../shared/editor/lists';
import { createDocument, docAttrs } from '../../shared/model/document';
import { headingLevels, LEVELS, outlineLevels } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';
import type { NumRef } from '../../shared/model/types';

import {
  isStyleList,
  levelText,
  MULTILEVEL_LIBRARY,
  multilevelCommand,
  sameList,
} from './multilevel';

const levelsOf = (id: string) => MULTILEVEL_LIBRARY.find((choice) => choice.id === id)!.levels;
const texts = (id: string, count = LEVELS) =>
  Array.from({ length: count }, (_, i) => levelText(levelsOf(id), i));

function stateOf(paragraphs: readonly PMNode[], from: number, to = from): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, paragraphs);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

const para = (text: string, style = 'Normal') =>
  schema.nodes.paragraph.create({ style }, schema.text(text));

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const num = (state: EditorState, index: number) =>
  state.doc.child(index).attrs.num as NumRef | null;

describe('multilevel list library', () => {
  it('offers seven whole lists of nine levels', () => {
    expect(MULTILEVEL_LIBRARY).toHaveLength(7);
    for (const { levels } of MULTILEVEL_LIBRARY) expect(levels).toHaveLength(LEVELS);
  });

  it('draws each level as the first item under the first of each level above', () => {
    expect(texts('parenthesis')).toEqual(['1)', 'a)', 'i)', '(1)', '(a)', '(i)', '1.', 'a.', 'i.']);
    expect(texts('outline', 3)).toEqual(['1.', '1.1.', '1.1.1.']);
    expect(texts('bullets', 4)).toEqual(['➢', '▪', '•', '➢']);
    expect(texts('article', 5)).toEqual(['Article I.', 'Section 1.01', '(a)', '(i)', '1)']);
    expect(texts('headings', 3)).toEqual(['1', '1.1', '1.1.1']);
    expect(texts('outlineHeadings', 5)).toEqual(['I.', 'A.', '1.', 'a)', '(1)']);
    expect(texts('chapter', 3)).toEqual(['Chapter 1', '', '']);
  });

  it('steps the plain lists in by 18pt, each marker hanging 18pt', () => {
    const levels = levelsOf('parenthesis');
    expect(levels.map((level) => level.indent)).toEqual([18, 36, 54, 72, 90, 108, 126, 144, 162]);
    expect(levels.every((level) => level.hanging === 18 && level.suffix === 'tab')).toBe(true);
    expect(isStyleList(levels)).toBe(false);
    expect(isStyleList(levelsOf('bullets'))).toBe(false);
  });

  it('binds the heading lists to the headings, the text a space after the number', () => {
    for (const id of ['article', 'headings', 'outlineHeadings', 'chapter']) {
      const levels = levelsOf(id);
      expect(isStyleList(levels)).toBe(true);
      levels.forEach((level, i) => {
        expect(level).toMatchObject({ style: `Heading${i + 1}`, indent: 0, hanging: 0 });
        expect(level.suffix).toBe(id === 'chapter' && i > 0 ? 'nothing' : 'space');
      });
    }
    expect(levelsOf('chapter')[1]).toMatchObject({ format: 'none', text: '' });
  });

  it('tells lists apart level by level', () => {
    expect(sameList(levelsOf('outline'), outlineLevels())).toBe(true);
    expect(sameList(levelsOf('headings'), headingLevels())).toBe(true);
    expect(sameList(levelsOf('outline'), levelsOf('headings'))).toBe(false);
    expect(sameList(levelsOf('outline'), outlineLevels().slice(0, 3))).toBe(false);
  });

  it('puts the selection in a new list, or restyles the list it is in at every level', () => {
    const state = stateOf([para('one'), para('two')], 2, 7);
    const listed = run(state, multilevelCommand(levelsOf('parenthesis'), false));
    expect(num(listed, 0)).toEqual({ numId: '1', level: 0 });
    const outlined = run(listed, multilevelCommand(levelsOf('outline'), true));
    expect(num(outlined, 1)).toEqual({ numId: '1', level: 0 });
    expect(sameList(selectionList(outlined)!.levels, outlineLevels())).toBe(true);
  });

  it('numbers every heading with a heading list', () => {
    const state = stateOf([para('Intro', 'Heading1'), para('body'), para('Part', 'Heading2')], 9);
    const listed = run(state, multilevelCommand(levelsOf('chapter'), false));
    expect(num(listed, 0)).toEqual({ numId: '1', level: 0 });
    expect(num(listed, 1)).toEqual({ numId: '1', level: 0 });
    expect(listed.doc.child(1).attrs.style).toBe('Heading1');
    expect(num(listed, 2)).toEqual({ numId: '1', level: 1 });
    expect(Object.keys(docAttrs(listed.doc).numbering.nums)).toEqual(['1']);
  });
});
