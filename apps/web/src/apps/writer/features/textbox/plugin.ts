import { keymap } from 'prosemirror-keymap';
import { NodeSelection, Plugin } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { TextBoxView } from './boxView';
import { selectTextBox, textBoxAt } from './textBox';

/** Draws text boxes, the one being typed in with its frame showing. */
export function textBoxPlugin(): Plugin {
  return new Plugin({
    props: {
      nodeViews: { text_box: (node, view, getPos) => new TextBoxView(node, view, getPos) },
      decorations(state) {
        const found = state.selection instanceof NodeSelection ? null : textBoxAt(state);
        if (!found) return null;
        const { node, pos } = found;
        return DecorationSet.create(state.doc, [
          Decoration.node(pos, pos + node.nodeSize, { class: 'w-box-active' }),
        ]);
      },
    },
  });
}

export const textBoxKeymap = () => keymap({ Escape: selectTextBox });
