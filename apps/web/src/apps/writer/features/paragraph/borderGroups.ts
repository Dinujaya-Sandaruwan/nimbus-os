import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { paragraphPara } from '../../shared/editor/paragraph';
import { borderCss, borderWidth } from '../../shared/model/css';
import { docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { Border, ParagraphBorders, ParaProps, Styles } from '../../shared/model/types';

/**
 * Word draws consecutive paragraphs with the same borders and indents as
 * one box: the top border above the first, the bottom below the last, the
 * "between" border between them, and the space between them inside the
 * box. Each paragraph's own CSS draws a whole box, so this plugin takes
 * the inner edges off and puts the between lines and spacing in. It also
 * moves side borders out into the margin, where Word draws them, which
 * needs the indent the paragraph gets from its style as well as its own.
 */

const SIDES = ['top', 'bottom', 'left', 'right', 'between'] as const;

export const drawn = (border: Border | undefined): border is Border =>
  !!border && border.style !== 'none';

/** What makes paragraphs one box, or null for a paragraph with no borders. */
function groupKey(para: ParaProps): string | null {
  const borders = para.borders ?? {};
  const visible = SIDES.filter((side) => drawn(borders[side])).map((side) => [side, borders[side]]);
  if (!visible.length) return null;
  return JSON.stringify([visible, para.indentLeft ?? 0, para.indentRight ?? 0]);
}

interface Member {
  pos: number;
  node: PMNode;
  para: ParaProps;
}

function boxStyle(member: Member, first: boolean, last: boolean): string {
  const { para } = member;
  const borders: ParagraphBorders = para.borders ?? {};
  const out: string[] = [];
  // The text stays at its indent; a side border and its space stand out
  // into the margin.
  for (const side of ['left', 'right'] as const) {
    const border = borders[side];
    if (!drawn(border)) continue;
    const indent = (side === 'left' ? para.indentLeft : para.indentRight) ?? 0;
    out.push(`margin-${side}: ${indent - border.space - borderWidth(border)}pt`);
  }
  if (!first) {
    const between = drawn(borders.between) ? borders.between : undefined;
    out.push(
      `border-top: ${between ? borderCss(between) : 'none'}`,
      `padding-top: ${(between?.space ?? 0) + (para.spaceBefore ?? 0)}pt`,
      'margin-top: 0',
    );
  }
  if (!last)
    out.push(
      'border-bottom: none',
      `padding-bottom: ${para.spaceAfter ?? 0}pt`,
      'margin-bottom: 0',
    );
  return out.join('; ');
}

function decorateGroup(members: Member[], out: Decoration[]) {
  members.forEach((member, index) => {
    const style = boxStyle(member, index === 0, index === members.length - 1);
    if (!style) return;
    out.push(Decoration.node(member.pos, member.pos + member.node.nodeSize, { style }, { style }));
  });
}

/** Groups the paragraphs among `parent`'s children, and looks inside the rest. */
function visit(parent: PMNode, start: number, styles: Styles, out: Decoration[]) {
  let group: Member[] = [];
  let key: string | null = null;
  parent.forEach((node, offset) => {
    const pos = start + offset;
    if (node.type !== schema.nodes.paragraph) {
      decorateGroup(group, out);
      group = [];
      key = null;
      if (!node.isTextblock && !node.isAtom) visit(node, pos + 1, styles, out);
      return;
    }
    const para = paragraphPara(styles, node);
    const next = groupKey(para);
    if (next === null || next !== key) {
      decorateGroup(group, out);
      group = [];
    }
    key = next;
    if (next !== null) group.push({ pos, node, para });
  });
  decorateGroup(group, out);
}

export function borderDecorations(doc: PMNode): DecorationSet {
  const out: Decoration[] = [];
  visit(doc, 0, docAttrs(doc).styles, out);
  return DecorationSet.create(doc, out);
}

const borderGroupsKey = new PluginKey<DecorationSet>('writerBorderGroups');

export function borderGroups(): Plugin {
  return new Plugin<DecorationSet>({
    key: borderGroupsKey,
    state: {
      init: (_config, state) => borderDecorations(state.doc),
      apply: (tr, previous) => (tr.docChanged ? borderDecorations(tr.doc) : previous),
    },
    props: {
      decorations: (state: EditorState) => borderGroupsKey.getState(state),
    },
  });
}
