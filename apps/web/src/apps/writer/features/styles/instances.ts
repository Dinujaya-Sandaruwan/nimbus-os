import type { Node as PMNode } from 'prosemirror-model';
import type { Command } from 'prosemirror-state';

import { MultiSelection } from '../../shared/editor/multiSelection';
import { docAttrs } from '../../shared/model/document';
import { characterStyle } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';

interface Span {
  from: number;
  to: number;
}

/**
 * Where a style is used: the text of each paragraph in a paragraph
 * style, and each stretch of text in a character style. A linked style
 * counts both.
 */
export function styleInstances(doc: PMNode, id: string): Span[] {
  const style = docAttrs(doc).styles.byId[id];
  if (!style) return [];
  const character = style.type === 'character' ? id : style.link;
  const spans: Span[] = [];
  doc.descendants((node, pos) => {
    if (node.type === schema.nodes.paragraph && style.type === 'paragraph') {
      if (node.attrs.style === id && node.content.size)
        spans.push({ from: pos + 1, to: pos + 1 + node.content.size });
      return true;
    }
    if (!node.isInline || !character || characterStyle(node.marks) !== character) return true;
    const last = spans.at(-1);
    if (last && last.to >= pos) last.to = Math.max(last.to, pos + node.nodeSize);
    else spans.push({ from: pos, to: pos + node.nodeSize });
    return true;
  });
  return spans;
}

/** How Word's menus name the style's instances: "Select All 3 Instance(s)". */
export const instancesLabel = (count: number, action: 'Select All' | 'Clear Formatting of') =>
  count
    ? `${action} ${count} Instance(s)`
    : `${action === 'Select All' ? 'Select All:' : 'Clear Formatting:'} Not Currently Used`;

/** Select All N Instance(s): every place the style is used, at once. */
export function selectInstances(id: string): Command {
  return (state, dispatch) => {
    const selection = MultiSelection.create(state.doc, styleInstances(state.doc, id));
    if (!selection) return false;
    dispatch?.(state.tr.setSelection(selection).scrollIntoView());
    return true;
  };
}

/** Clear Formatting of N Instance(s): its paragraphs go back to Normal, its text to plain. */
export function clearInstances(id: string): Command {
  return (state, dispatch) => {
    const spans = styleInstances(state.doc, id);
    if (!spans.length) return false;
    if (!dispatch) return true;
    const tr = state.tr;
    const style = docAttrs(state.doc).styles.byId[id];
    const character = style?.type === 'character' ? id : style?.link;
    state.doc.descendants((node, pos) => {
      if (
        node.type === schema.nodes.paragraph &&
        node.attrs.style === id &&
        style?.type === 'paragraph'
      )
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, style: 'Normal' });
      if (node.isInline && character && characterStyle(node.marks) === character)
        tr.removeMark(pos, pos + node.nodeSize, schema.marks.char_style);
    });
    dispatch(tr);
    return true;
  };
}
