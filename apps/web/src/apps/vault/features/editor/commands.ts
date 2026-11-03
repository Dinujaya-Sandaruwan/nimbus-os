import { syntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, type StateCommand } from '@codemirror/state';

import type { SyntaxNode } from '@lezer/common';

import {
  continueList,
  indentLines,
  insertLink,
  toggledTask,
  wrapSelection,
  type Edit,
} from './editing';

function apply({ state, dispatch }: Parameters<StateCommand>[0], edit: Edit | null): boolean {
  if (!edit) return false;
  dispatch(
    state.update({
      changes: { from: edit.from, to: edit.to, insert: edit.text },
      selection: { anchor: edit.select.start, head: edit.select.end },
      userEvent: 'input',
      scrollIntoView: true,
    }),
  );
  return true;
}

const mainSelection = (state: EditorState) => ({
  start: state.selection.main.from,
  end: state.selection.main.to,
});

export interface CodeBlockSpan {
  from: number;
  to: number;
  /** A fence with no closing fence runs on to the end of the note. */
  closed: boolean;
}

export function codeBlockAt(state: EditorState, pos: number): CodeBlockSpan | null {
  let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1);
  for (; node; node = node.parent) {
    if (node.name === 'CodeBlock') return { from: node.from, to: node.to, closed: true };
    if (node.name === 'FencedCode') {
      return { from: node.from, to: node.to, closed: node.getChildren('CodeMark').length > 1 };
    }
  }
  return null;
}

/** Enter carries a list on, except in code, where "- " is just text. */
export const enterInList: StateCommand = (target) => {
  const { state } = target;
  if (state.selection.ranges.length > 1 || !state.selection.main.empty) return false;
  if (codeBlockAt(state, state.selection.main.head)) return false;
  return apply(target, continueList(state.doc.toString(), mainSelection(state)));
};

const indent =
  (outdent: boolean): StateCommand =>
  (target) => {
    // Tab always belongs to the note, even when there's nothing to change.
    apply(target, indentLines(target.state.doc.toString(), mainSelection(target.state), outdent));
    return true;
  };

export const indentMore = indent(false);
export const indentLess = indent(true);

const wrap =
  (marker: '*' | '**'): StateCommand =>
  ({ state, dispatch }) => {
    const text = state.doc.toString();
    const transaction = state.changeByRange((range) => {
      const edit = wrapSelection(text, { start: range.from, end: range.to }, marker);
      return {
        changes: { from: edit.from, to: edit.to, insert: edit.text },
        range: EditorSelection.range(edit.select.start, edit.select.end),
      };
    });
    dispatch(state.update(transaction, { userEvent: 'input', scrollIntoView: true }));
    return true;
  };

/** Every line the selection touches becomes a task, or is ticked or unticked. */
export const toggleTaskLines: StateCommand = ({ state, dispatch }) => {
  const seen = new Set<number>();
  const changes = state.selection.ranges.flatMap((range) => {
    const lines = [];
    const last = state.doc.lineAt(range.to).number;
    for (let at = state.doc.lineAt(range.from).number; at <= last; at++) {
      if (seen.has(at)) continue;
      seen.add(at);
      const line = state.doc.line(at);
      lines.push({ from: line.from, to: line.to, insert: toggledTask(line.text) });
    }
    return lines;
  });
  const set = state.changes(changes);
  dispatch(
    state.update({
      changes: set,
      selection: state.selection.map(set, 1),
      userEvent: 'input',
      scrollIntoView: true,
    }),
  );
  return true;
};

export const toggleBold = wrap('**');
export const toggleItalic = wrap('*');

export const addLink: StateCommand = (target) =>
  apply(target, insertLink(target.state.doc.toString(), mainSelection(target.state)));
