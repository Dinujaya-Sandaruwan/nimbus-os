import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, runScopeHandlers } from '@codemirror/view';
import { afterEach, describe, expect, it } from 'vitest';

import { linkBrackets, typeLinkBracket } from './linkBrackets';
import { noteLanguage } from './syntax';

let view: EditorView | null = null;

function viewOf(doc: string, caret: number, extra: Extension = []) {
  const state = EditorState.create({
    doc,
    selection: { anchor: caret },
    extensions: [noteLanguage, linkBrackets, extra],
  });
  ensureSyntaxTree(state, doc.length, 5000);
  view = new EditorView({ state });
  return view;
}

/** Types a bracket, falling back to inserting it as the editor would. */
function type(on: EditorView, text: string) {
  const { head } = on.state.selection.main;
  if (typeLinkBracket(on, head, head, text)) return;
  on.dispatch({
    changes: { from: head, insert: text },
    selection: { anchor: head + text.length },
  });
}

const textOf = (on: EditorView) => {
  const { head } = on.state.selection.main;
  const doc = on.state.doc.toString();
  return `${doc.slice(0, head)}|${doc.slice(head)}`;
};

afterEach(() => {
  view?.destroy();
  view = null;
});

describe('typing a link', () => {
  it('closes [[ with the caret between', () => {
    const on = viewOf('see ', 4);
    type(on, '[');
    expect(textOf(on)).toBe('see [|');
    type(on, '[');
    expect(textOf(on)).toBe('see [[|]]');
  });

  it('reports the closing as typing, which is what opens suggestions', () => {
    let typed = false;
    const on = viewOf(
      '[',
      1,
      EditorView.updateListener.of((update) => {
        typed = update.transactions.some((tr) => tr.isUserEvent('input.type'));
      }),
    );
    type(on, '[');
    expect(typed).toBe(true);
  });

  it('closes an embed too, and leaves a third bracket or a closed pair alone', () => {
    const embed = viewOf('![', 2);
    type(embed, '[');
    expect(textOf(embed)).toBe('![[|]]');
    embed.destroy();
    const third = viewOf('[[', 2);
    type(third, '[');
    expect(textOf(third)).toBe('[[[|');
    third.destroy();
    const closed = viewOf('[]]', 1);
    type(closed, '[');
    expect(textOf(closed)).toBe('[[|]]');
  });

  it('leaves brackets in code as they are', () => {
    const fence = viewOf('```\na[\n```', 6);
    type(fence, '[');
    expect(textOf(fence)).toBe('```\na[[|\n```');
    fence.destroy();
    const inline = viewOf('`a[ b`', 3);
    type(inline, '[');
    expect(textOf(inline)).toBe('`a[[| b`');
  });

  it('steps over the closing brackets when they are typed', () => {
    const on = viewOf('[[Plan]] x', 6);
    type(on, ']');
    expect(textOf(on)).toBe('[[Plan]|] x');
    type(on, ']');
    expect(textOf(on)).toBe('[[Plan]]| x');
    type(on, ']');
    expect(textOf(on)).toBe('[[Plan]]]| x');
  });

  it('types ] as usual outside a link', () => {
    const on = viewOf('[a] b', 2);
    type(on, ']');
    expect(textOf(on)).toBe('[a]|] b');
  });

  it('takes back an empty pair with one Backspace', () => {
    const on = viewOf('see [[]] x', 6);
    document.body.append(on.dom);
    const key = new KeyboardEvent('keydown', { key: 'Backspace', keyCode: 8 });
    expect(runScopeHandlers(on, key, 'editor')).toBe(true);
    expect(textOf(on)).toBe('see | x');
  });

  it('leaves Backspace to the editor in a link with text', () => {
    const on = viewOf('[[a]]', 3);
    document.body.append(on.dom);
    const key = new KeyboardEvent('keydown', { key: 'Backspace', keyCode: 8 });
    expect(runScopeHandlers(on, key, 'editor')).toBe(false);
  });
});
