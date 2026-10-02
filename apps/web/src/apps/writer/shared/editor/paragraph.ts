import type { Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs } from '../model/document';
import { mergePara, resolveParagraphStyle } from '../model/resolve';
import { schema } from '../model/schema';
import type { ParaProps, Styles } from '../model/types';

/**
 * Paragraph formatting of the selection: reading what it has for the
 * ribbon, and setting it as the Paragraph group and Word's shortcuts do.
 * A paragraph's `props` hold only its direct formatting, what differs
 * from its style, as `w:pPr` does.
 */

export type ParaKey = keyof ParaProps;
export type ParaPatch = { [K in ParaKey]?: ParaProps[K] | null };

export interface SelectedParagraph {
  node: PMNode;
  pos: number;
}

/** Every paragraph the selection touches, including those in table cells. */
export function selectedParagraphs(state: EditorState): SelectedParagraph[] {
  const out: SelectedParagraph[] = [];
  const seen = new Set<number>();
  for (const { $from, $to } of state.selection.ranges) {
    state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
      if (node.type !== schema.nodes.paragraph) return true;
      if (!seen.has(pos)) {
        seen.add(pos);
        out.push({ node, pos });
      }
      return false;
    });
  }
  return out;
}

/** What a paragraph gets from its style, before its own formatting. */
export function styledPara(styles: Styles, node: PMNode): ParaProps {
  return resolveParagraphStyle(styles, String(node.attrs.style)).para;
}

/** The formatting a paragraph has, its style and its own formatting applied. */
export function paragraphPara(styles: Styles, node: PMNode): ParaProps {
  return mergePara(styledPara(styles, node), node.attrs.props as ParaProps);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What a property no style sets means, so setting it to that stores nothing. */
const UNSET: ParaProps = {
  align: 'left',
  indentLeft: 0,
  indentRight: 0,
  indentFirst: 0,
  spaceBefore: 0,
  spaceAfter: 0,
  line: 1,
  lineRule: 'auto',
  contextualSpacing: false,
  keepNext: false,
  keepLines: false,
  pageBreakBefore: false,
  widowControl: false,
  shading: 'auto',
};

/**
 * The formatting all the selected paragraphs share: properties that differ
 * between them are left out, so mixed alignment presses no align button.
 * `filled` fills in what no style sets with Word's defaults first, so a
 * property left out is always a mixed one, as a dialog needs.
 */
export function selectionPara(state: EditorState, filled = false): ParaProps {
  const { styles } = docAttrs(state.doc);
  const [first, ...rest] = selectedParagraphs(state).map(({ node }) =>
    filled ? { ...UNSET, ...paragraphPara(styles, node) } : paragraphPara(styles, node),
  );
  if (!first) return {};
  const common: ParaProps = {};
  for (const key of Object.keys(first) as ParaKey[]) {
    if (rest.every((para) => same(para[key], first[key])))
      Object.assign(common, { [key]: first[key] });
  }
  return common;
}

/**
 * Applies a patch to a paragraph's own formatting. A property set to what
 * the style already gives (or, where no style sets it, Word's default), or
 * to null, is dropped, so the paragraph follows its style again.
 */
export function patchPara(direct: ParaProps, patch: ParaPatch, styled: ParaProps): ParaProps {
  const out = new Map(Object.entries(direct));
  for (const key of Object.keys(patch) as ParaKey[]) {
    const value = patch[key];
    if (value === null || value === undefined || same(value, styled[key] ?? UNSET[key]))
      out.delete(key);
    else out.set(key, value);
  }
  return Object.fromEntries(out);
}

/**
 * Sets paragraph formatting on every selected paragraph, each getting the
 * patch `fn` gives for its own formatting (so Increase Indent steps each).
 */
export function updatePara(fn: (para: ParaProps, node: PMNode) => ParaPatch): Command {
  return (state, dispatch) => {
    const { styles } = docAttrs(state.doc);
    const tr = state.tr;
    for (const { node, pos } of selectedParagraphs(state)) {
      const direct = node.attrs.props as ParaProps;
      const styled = styledPara(styles, node);
      const next = patchPara(direct, fn(mergePara(styled, direct), node), styled);
      if (!same(next, direct)) tr.setNodeAttribute(pos, 'props', next);
    }
    if (!tr.docChanged) return false;
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}

export const setPara = (patch: ParaPatch): Command => updatePara(() => patch);

/** Ctrl+Q: takes the direct paragraph formatting off, back to the style's. */
export const resetPara: Command = (state, dispatch) => {
  const tr = state.tr;
  for (const { node, pos } of selectedParagraphs(state))
    if (Object.keys(node.attrs.props as ParaProps).length) tr.setNodeAttribute(pos, 'props', {});
  if (!tr.docChanged) return false;
  dispatch?.(tr.scrollIntoView());
  return true;
};
