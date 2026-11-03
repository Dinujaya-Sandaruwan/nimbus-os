import { syntaxTree } from '@codemirror/language';
import { Prec, type EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';

import { autoCloseLink, removeEmptyLink, stepOverLinkClose, type Edit } from './editing';

const NOT_PROSE = new Set([
  'FencedCode',
  'CodeBlock',
  'InlineCode',
  'CodeText',
  'CommentBlock',
  'Comment',
  'VaultComment',
  'HTMLBlock',
]);

/** Whether the caret is where `[[` and `#` are only characters. */
export function inLiteralText(state: EditorState, at: number): boolean {
  let node: SyntaxNode | null = syntaxTree(state).resolveInner(at, -1);
  for (; node; node = node.parent) {
    if (NOT_PROSE.has(node.name)) return true;
  }
  return false;
}

function applyOnLine(view: EditorView, at: number, edit: Edit, userEvent: string) {
  const { from } = view.state.doc.lineAt(at);
  view.dispatch({
    changes: { from: from + edit.from, to: from + edit.to, insert: edit.text },
    selection: { anchor: from + edit.select.start },
    userEvent,
    scrollIntoView: true,
  });
}

/** Handles a bracket about to be typed; says whether it did. */
export function typeLinkBracket(view: EditorView, from: number, to: number, text: string): boolean {
  if (text !== '[' && text !== ']') return false;
  const { state } = view;
  if (from !== to || state.selection.ranges.length > 1 || inLiteralText(state, from)) return false;
  const line = state.doc.lineAt(from);
  const edit = (text === '[' ? autoCloseLink : stepOverLinkClose)(line.text, from - line.from);
  if (!edit) return false;
  // As typing, so that suggestions open.
  applyOnLine(view, from, edit, text === '[' ? 'input.type' : 'select');
  return true;
}

function deleteEmptyLink(view: EditorView): boolean {
  const { state } = view;
  const { main } = state.selection;
  if (!main.empty || state.selection.ranges.length > 1) return false;
  const line = state.doc.lineAt(main.head);
  const edit = removeEmptyLink(line.text, main.head - line.from);
  if (!edit) return false;
  applyOnLine(view, main.head, edit, 'delete.backward');
  return true;
}

/** `[[` closes itself, typing `]` steps over what it closed, and Backspace takes back the pair. */
export const linkBrackets: Extension = [
  EditorView.inputHandler.of(typeLinkBracket),
  Prec.high(keymap.of([{ key: 'Backspace', run: deleteEmptyLink }])),
];
