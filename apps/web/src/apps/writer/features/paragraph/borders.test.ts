import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { selectionPara } from '../../shared/editor/paragraph';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

import { applyBorders, defaultBorder, hasBorders } from './borders';

function stateOf(style = 'Normal'): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style }, schema.text('Text')),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, 2) });
}

function run(state: EditorState, ...commands: Command[]): EditorState {
  let next = state;
  for (const command of commands) command(next, (tr) => (next = next.apply(tr)));
  return next;
}

const props = (state: EditorState) => state.doc.child(0).attrs.props as ParaProps;

describe('borders', () => {
  it('draws a side, and takes it away when it is there', () => {
    const bottom = run(stateOf(), applyBorders('bottom'));
    expect(props(bottom)).toEqual({ borders: { bottom: defaultBorder('bottom') } });
    expect(hasBorders(selectionPara(bottom), 'bottom')).toBe(true);
    expect(props(run(bottom, applyBorders('bottom')))).toEqual({});
  });

  it('draws all, outside and inside borders, and none', () => {
    const all = run(stateOf(), applyBorders('all'));
    expect(Object.keys(props(all).borders ?? {})).toEqual([
      'top',
      'bottom',
      'left',
      'right',
      'between',
    ]);
    expect(hasBorders(selectionPara(all), 'outside')).toBe(true);
    // Every outside side is there, so Outside Borders takes them away.
    const inside = run(all, applyBorders('outside'));
    expect(props(inside)).toEqual({ borders: { between: defaultBorder('between') } });
    expect(props(run(all, applyBorders('none')))).toEqual({});
    expect(hasBorders(selectionPara(stateOf()), 'none')).toBe(true);
  });

  it("stores only how a paragraph's borders differ from its style's", () => {
    const quote = stateOf('IntenseQuote');
    expect(hasBorders(selectionPara(quote), 'top')).toBe(true);
    const bare = run(quote, applyBorders('none'));
    const none = { style: 'none', width: 0, color: 'auto', space: 0 };
    expect(props(bare)).toEqual({ borders: { top: none, bottom: none } });
    expect(hasBorders(selectionPara(bare), 'none')).toBe(true);
    expect(props(run(bare, applyBorders('top')))).toEqual({
      borders: { top: defaultBorder('top'), bottom: none },
    });
  });
});
