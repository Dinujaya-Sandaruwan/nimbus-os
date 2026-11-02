import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { selectionList } from '../../shared/editor/lists';
import { createDocument } from '../../shared/model/document';
import { addList, bulletLevels, emptyNumbering, outlineLevels } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';
import type { NumLevel } from '../../shared/model/types';

import {
  BULLET_LIBRARY,
  choiceCommand,
  choiceLevels,
  documentChoices,
  levelAt,
  markerText,
  NUMBER_LIBRARY,
} from './library';

const choice = (library: typeof BULLET_LIBRARY, id: string) =>
  library.find((entry) => entry.id === id)!.level;

describe('list libraries', () => {
  it('moves a choice to deeper levels with their indents and numbers', () => {
    const roman = levelAt(choice(NUMBER_LIBRARY, 'upperRoman'), 2);
    expect(roman).toMatchObject({ format: 'upperRoman', text: '%3.', indent: 108, align: 'right' });
    const circle = levelAt(choice(BULLET_LIBRARY, 'circle'), 1);
    expect(circle).toMatchObject({ text: 'o', indent: 72, run: { font: 'Courier New' } });
    expect(levelAt(choice(BULLET_LIBRARY, 'diamond'), 1).run?.font).toBeUndefined();
  });

  it('starts new lists with the usual levels below the choice', () => {
    const paren = choice(NUMBER_LIBRARY, 'lowerLetterParen');
    const fresh = choiceLevels(paren, false);
    expect(fresh.map((level) => level.text).slice(0, 3)).toEqual(['%1)', '%2.', '%3.']);
    expect(fresh[1]?.format).toBe('lowerLetter');
    const restyled = choiceLevels(paren, true);
    expect(restyled.every((level) => level.format === 'lowerLetter')).toBe(true);
    expect(restyled[4]?.text).toBe('%5)');
  });

  it("offers the document's own markers, once, beside the library's", () => {
    let { numbering } = addList(emptyNumbering(), bulletLevels([['★'], ['•']]));
    ({ numbering } = addList(numbering, outlineLevels(), true));
    const bullets = documentChoices(numbering, 'bullet');
    expect(bullets.map((level) => level.text)).toEqual(['★']);
    expect(bullets[0]).toMatchObject({ indent: 36 });
    // Only 1. of the outline counts itself alone; 1. is in the library.
    expect(documentChoices(numbering, 'number')).toEqual([]);
  });

  it('writes markers as the tiles show them', () => {
    expect(markerText(choice(NUMBER_LIBRARY, 'upperRoman'), 3)).toBe('III.');
    expect(markerText(choice(NUMBER_LIBRARY, 'decimalParen'), 2)).toBe('2)');
    expect(markerText(choice(BULLET_LIBRARY, 'check'), 5)).toBe('✓');
  });

  it('applies a choice as a new list, a restyle or a change of kind', () => {
    const blank = createDocument({ locale: 'en-US' });
    const doc = blank.type.create(blank.attrs, [
      schema.nodes.paragraph.create(null, schema.text('one')),
    ]);
    const apply = (state: EditorState, first: NumLevel) => {
      let next = state;
      choiceCommand(first)(state, (tr) => (next = state.apply(tr)));
      return next;
    };
    const first = (state: EditorState) => {
      const current = selectionList(state);
      return current?.levels[current.level ?? 0];
    };
    const plain = EditorState.create({ doc, selection: TextSelection.create(doc, 1) });
    const numbered = apply(plain, choice(NUMBER_LIBRARY, 'upperLetter'));
    expect(first(numbered)).toMatchObject({ format: 'upperLetter', text: '%1.' });
    const restyled = apply(numbered, choice(NUMBER_LIBRARY, 'lowerRoman'));
    expect(first(restyled)).toMatchObject({ format: 'lowerRoman', text: '%1.' });
    expect(selectionList(restyled)?.numId).toBe(selectionList(numbered)?.numId);
    const bulleted = apply(restyled, choice(BULLET_LIBRARY, 'arrow'));
    expect(first(bulleted)).toMatchObject({ format: 'bullet', text: '➢' });
    expect(selectionList(bulleted)?.levels[1]?.text).toBe('o');
  });
});
