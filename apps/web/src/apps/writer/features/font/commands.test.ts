import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { selectionRun } from '../../shared/editor/format';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { changeCase, changeCaseText, cycleCase, growFont, growSize, shrinkSize } from './commands';

function stateOf(text: string, from: number, to = from): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text(text)),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

describe('font sizes', () => {
  it('grows and shrinks through Word’s sizes', () => {
    expect(growSize(11)).toBe(12);
    expect(growSize(12)).toBe(14);
    expect(growSize(11.5)).toBe(12);
    expect(growSize(72)).toBe(80);
    expect(growSize(5)).toBe(6);
    expect(growSize(1638)).toBe(1638);
    expect(shrinkSize(12)).toBe(11);
    expect(shrinkSize(80)).toBe(72);
    expect(shrinkSize(95)).toBe(90);
    expect(shrinkSize(8)).toBe(7);
    expect(shrinkSize(1)).toBe(1);
  });

  it('grows the selection from the size its style gives', () => {
    expect(selectionRun(run(stateOf('Hello', 1, 6), growFont)).size).toBe(12);
  });
});

describe('change case', () => {
  it('changes text the five ways Word does', () => {
    const text = 'the QUICK fox. it ran';
    expect(changeCaseText(text, 'sentence')).toBe('The quick fox. It ran');
    expect(changeCaseText(text, 'lower')).toBe('the quick fox. it ran');
    expect(changeCaseText(text, 'upper')).toBe('THE QUICK FOX. IT RAN');
    expect(changeCaseText(text, 'title')).toBe('The Quick Fox. It Ran');
    expect(changeCaseText(text, 'toggle')).toBe('THE quick FOX. IT RAN');
  });

  it('carries on from the text before it', () => {
    expect(changeCaseText('ick fox', 'title', 'the qu')).toBe('ick Fox');
    expect(changeCaseText('next one', 'sentence', 'Done. ')).toBe('Next one');
    expect(changeCaseText("don't", 'title')).toBe("Don't");
  });

  it('changes the word at the cursor and keeps the selection', () => {
    const next = run(stateOf('hello world', 8), changeCase('upper'));
    expect(next.doc.textContent).toBe('hello WORLD');
    const selected = run(stateOf('hello world', 1, 6), changeCase('title'));
    expect(selected.doc.textContent).toBe('Hello world');
    expect([selected.selection.from, selected.selection.to]).toEqual([1, 6]);
  });

  it('cycles UPPERCASE, lowercase and Capitalize Each Word with Shift+F3', () => {
    let state = stateOf('Hello world', 1, 12);
    state = run(state, cycleCase);
    expect(state.doc.textContent).toBe('HELLO WORLD');
    state = run(state, cycleCase);
    expect(state.doc.textContent).toBe('hello world');
    state = run(state, cycleCase);
    expect(state.doc.textContent).toBe('Hello World');
  });
});
