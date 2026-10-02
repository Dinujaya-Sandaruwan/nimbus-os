import { DOMSerializer, Fragment, type Node as PMNode } from 'prosemirror-model';
import { Plugin, type Command, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { fontCss } from '../../shared/model/css';
import { schema } from '../../shared/model/schema';
import type { DropCap, ParaProps } from '../../shared/model/types';

import styles from './dropCap.module.css';

/** Word's Drop Cap Options: three lines, touching the text. */
export const DEFAULT_DROP_CAP: DropCap = { mode: 'drop', lines: 3, distance: 0 };
export const MAX_LINES = 10;
/** Word allows up to 22 inches from the text. */
export const MAX_DISTANCE = 22 * 72;

/** The paragraph the cursor is in, when a drop cap can begin it. */
function dropParagraph(state: EditorState): { node: PMNode; pos: number } | null {
  const { $from } = state.selection;
  const node = $from.parent;
  if (node.type !== schema.nodes.paragraph || node.attrs.num) return null;
  // Word keeps drop caps out of tables.
  for (let depth = $from.depth; depth > 0; depth--)
    if ($from.node(depth).type.spec.tableRole) return null;
  return firstLetter(node) ? { node, pos: $from.before() } : null;
}

/** The letter a drop cap makes large, with its formatting. */
export function firstLetter(paragraph: PMNode): PMNode | null {
  const first = paragraph.firstChild;
  const letter = first?.isText ? /^\S/u.exec(first.text ?? '')?.[0] : undefined;
  return first && letter ? schema.text(letter, first.marks) : null;
}

/** The drop cap of the paragraph at the cursor; undefined where there can't be one. */
export function currentDropCap(state: EditorState): DropCap | null | undefined {
  const found = dropParagraph(state);
  return found ? ((found.node.attrs.props as ParaProps).dropCap ?? null) : undefined;
}

/** Drops the first letter of the paragraph at the cursor, or with null takes the drop cap off. */
export function setDropCap(dropCap: DropCap | null): Command {
  return (state, dispatch) => {
    const found = dropParagraph(state);
    if (!found) return false;
    const props: ParaProps = { ...(found.node.attrs.props as ParaProps) };
    if (dropCap) props.dropCap = dropCap;
    else delete props.dropCap;
    dispatch?.(state.tr.setNodeAttribute(found.pos, 'props', props).scrollIntoView());
    return true;
  };
}

let serializer: DOMSerializer | null = null;

/** The letter drawn in the margin, a copy with its formatting. */
function marginLetter(letter: PMNode): HTMLElement {
  serializer ??= DOMSerializer.fromSchema(schema);
  const dom = document.createElement('span');
  dom.className = styles.marginLetter ?? '';
  dom.contentEditable = 'false';
  dom.setAttribute('aria-hidden', 'true');
  dom.append(serializer.serializeFragment(Fragment.from(letter)));
  return dom;
}

/** The custom properties the stylesheet draws a drop cap from. */
function dropStyle(dropCap: DropCap): string {
  const font = dropCap.font ? ` --w-drop-font: ${fontCss(dropCap.font)};` : '';
  return `--w-drop-lines: ${dropCap.lines}; --w-drop-gap: ${dropCap.distance}pt;${font}`;
}

/**
 * Each drop cap. Dropped, the paragraph's own first letter is drawn large
 * (browsers sink a letter into the lines only as ::first-letter). In the
 * margin, a copy stands left of the text and the letter in the text is
 * hidden; either way the letter stays in the text for typing and selecting.
 */
export function dropCapDecorations(doc: PMNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type !== schema.nodes.paragraph) return !node.isTextblock;
    const dropCap = (node.attrs.props as ParaProps).dropCap;
    const letter = dropCap && !node.attrs.num ? firstLetter(node) : null;
    if (!dropCap || !letter) return false;
    const margin = dropCap.mode === 'margin';
    decorations.push(
      Decoration.node(pos, pos + node.nodeSize, {
        class: (margin ? styles.margin : styles.drop) ?? '',
        style: dropStyle(dropCap),
      }),
    );
    if (margin) {
      const start = pos + 1;
      const key = JSON.stringify(letter.toJSON());
      decorations.push(
        Decoration.widget(start, () => marginLetter(letter), {
          side: -1,
          key,
          ignoreSelection: true,
        }),
        Decoration.inline(start, start + letter.nodeSize, { class: styles.hidden ?? '' }),
      );
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

/** Draws the document's drop caps. */
export function dropCapPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    state: {
      init: (_, state) => dropCapDecorations(state.doc),
      apply: (tr, set) => (tr.docChanged ? dropCapDecorations(tr.doc) : set),
    },
    props: {
      decorations(state) {
        return this.getState(state);
      },
    },
  });
}
