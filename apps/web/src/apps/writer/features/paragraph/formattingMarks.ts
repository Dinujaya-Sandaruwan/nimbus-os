import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey, type Command, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { relayout } from '../../shared/editor/layout';
import { schema } from '../../shared/model/schema';

import './formattingMarks.css';

/**
 * Show/Hide ¶: Word's formatting marks. A ¶ ends each paragraph (¤ the last
 * one in a table cell), a dot sits in each space, a degree sign in each
 * non-breaking space and an ↵ before each line break. Tabs, page breaks and
 * hidden text are drawn by CSS under the `w-marks` class. The marks are
 * decorations, so they are never part of the text and never copied.
 */

interface MarksState {
  show: boolean;
  decorations: DecorationSet;
}

const marksKey = new PluginKey<MarksState>('writerFormattingMarks');

function markElement(className: string): () => HTMLElement {
  return () => {
    const el = document.createElement('span');
    el.className = `w-mark ${className}`;
    el.contentEditable = 'false';
    return el;
  };
}

const paragraphMark = markElement('w-mark-para');
const cellMark = markElement('w-mark-cell');
const breakMark = markElement('w-mark-break');

const CELLS = new Set([schema.nodes.table_cell, schema.nodes.table_header]);

export function marksDecorations(doc: PMNode): DecorationSet {
  const out: Decoration[] = [];
  doc.descendants((node, pos, parent, index) => {
    if (node.isTextblock) {
      const endOfCell = !!parent && CELLS.has(parent.type) && index === parent.childCount - 1;
      out.push(
        Decoration.widget(pos + node.nodeSize - 1, endOfCell ? cellMark : paragraphMark, {
          side: 1,
          marks: [],
          ignoreSelection: true,
          key: endOfCell ? 'cell' : 'para',
        }),
      );
      return true;
    }
    if (node.type === schema.nodes.hard_break) {
      out.push(
        Decoration.widget(pos, breakMark, {
          side: -1,
          marks: [],
          ignoreSelection: true,
          key: 'break',
        }),
      );
      return false;
    }
    if (!node.isText) return true;
    const text = node.text ?? '';
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === ' ')
        out.push(Decoration.inline(pos + i, pos + i + 1, { class: 'w-mark-space' }));
      else if (char === ' ')
        out.push(Decoration.inline(pos + i, pos + i + 1, { class: 'w-mark-nbsp' }));
    }
    return false;
  });
  return DecorationSet.create(doc, out);
}

export const marksShown = (state: EditorState): boolean => marksKey.getState(state)?.show ?? false;

/** Shows the formatting marks, or hides them. Not an edit, so not undone. */
export const toggleMarks: Command = (state, dispatch) => {
  if (!marksKey.getState(state)) return false;
  dispatch?.(relayout(state.tr.setMeta(marksKey, true).setMeta('addToHistory', false)));
  return true;
};

export function formattingMarks(): Plugin {
  return new Plugin<MarksState>({
    key: marksKey,
    state: {
      init: () => ({ show: false, decorations: DecorationSet.empty }),
      apply(tr, value) {
        const show = tr.getMeta(marksKey) ? !value.show : value.show;
        if (!show) return value.show ? { show, decorations: DecorationSet.empty } : value;
        if (show === value.show && !tr.docChanged) return value;
        return { show, decorations: marksDecorations(tr.doc) };
      },
    },
    props: {
      decorations: (state) => marksKey.getState(state)?.decorations,
      attributes: (state): Record<string, string> =>
        marksShown(state) ? { class: 'w-marks' } : {},
    },
  });
}
