import { keymap } from 'prosemirror-keymap';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import type { Node as PMNode } from 'prosemirror-model';

import { schema } from '../../shared/model/schema';

import { EquationView } from './equationView';
import { insertEquation, isDisplay } from './equations';

/** Marks each equation alone in its paragraph, which the view draws as display math. */
function displayEquations(doc: PMNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type !== schema.nodes.equation) return !node.isInline;
    if (isDisplay(doc.resolve(pos))) {
      decorations.push(Decoration.node(pos, pos + node.nodeSize, {}, { display: true }));
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

const key = new PluginKey<DecorationSet>('equations');

/** Draws equations, those on a line of their own centred and full size. */
export function equationPlugin(): Plugin<DecorationSet> {
  return new Plugin({
    key,
    state: {
      init: (_, state) => displayEquations(state.doc),
      apply: (tr, set) => (tr.docChanged ? displayEquations(tr.doc) : set),
    },
    props: {
      decorations: (state) => key.getState(state),
      nodeViews: {
        equation: (node, view, getPos, decorations) =>
          new EquationView(node, view, getPos, decorations),
      },
    },
  });
}

/** Word's Alt+= for a new equation. */
export const equationKeymap = () => keymap({ 'Alt-=': insertEquation() });
