import type { Mark, Node as PMNode } from 'prosemirror-model';
import { NodeSelection, TextSelection, type Command, type EditorState } from 'prosemirror-state';

import { DEFAULT_BOX, type BoxAttrs } from '../../shared/model/box';
import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

/** The text box the selection is in, or the one selected. */
export function textBoxAt(state: EditorState): { node: PMNode; pos: number } | null {
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type === schema.nodes.text_box)
    return { node: selection.node, pos: selection.from };
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--)
    if ($from.node(depth).type === schema.nodes.text_box)
      return { node: $from.node(depth), pos: $from.before(depth) };
  return null;
}

/** Word's name for the next text box: Text Box 1, Text Box 2 and on. */
function nextName(doc: PMNode): string {
  let count = 0;
  doc.descendants((node) => {
    if (node.type === schema.nodes.text_box) count++;
    return node.isBlock;
  });
  return `Text Box ${count + 1}`;
}

export type TextBoxDesign = 'simple' | 'sidebar' | 'quote';

interface Design {
  label: string;
  /** The box's attributes for a column `column` points wide. */
  box: (column: number) => Partial<BoxAttrs>;
  paragraph?: ParaProps;
  marks?: Mark[];
  text: string[];
}

const DRAG_HINT = 'To place this text box anywhere on the page, just drag it.';

/** Insert ▸ Text Box's built-in boxes, their placeholder text Word's own. */
export const DESIGNS: Record<TextBoxDesign, Design> = {
  simple: {
    label: 'Simple Text Box',
    box: (column) => ({ width: Math.min(column, 252), x: 0 }),
    text: [
      `[Grab your reader’s attention with a great quote from the document or use this space to emphasize a key point. ${DRAG_HINT}]`,
    ],
  },
  sidebar: {
    label: 'Sidebar',
    box: (column) => {
      const width = Math.min(column, 158.4);
      return { width, x: column - width, fill: 'accent1+80', line: null };
    },
    text: [
      '[Sidebars are great for calling out important points from your text or adding additional info for quick reference, such as a schedule.',
      'They are typically placed on the left, right, top or bottom of the page. But you can easily drag them to any position you prefer.',
      'When you’re ready to add your content, just click here and start typing.]',
    ],
  },
  quote: {
    label: 'Pull Quote',
    box: (column) => {
      const width = Math.round(column * 0.7);
      return {
        width,
        x: (column - width) / 2,
        wrap: 'topBottom',
        fill: null,
        line: { width: 1.5, color: 'accent1' },
      };
    },
    paragraph: { align: 'center' },
    marks: [
      schema.marks.italic.create(),
      schema.marks.size.create({ pt: 14 }),
      schema.marks.color.create({ value: 'accent1' }),
    ],
    text: [`[“Grab your reader’s attention with a great quote from the document. ${DRAG_HINT}”]`],
  },
};

/** A new text box holding `paragraphs`, its name the next free one. */
export function newTextBox(state: EditorState, attrs: Partial<BoxAttrs>, paragraphs: PMNode[]) {
  return schema.nodes.text_box.create(
    { ...DEFAULT_BOX, name: nextName(state.doc), ...attrs },
    paragraphs.length ? paragraphs : [schema.nodes.paragraph.create()],
  );
}

/** Where a box goes in: before the top-level block the cursor is in; null inside a box. */
export function anchorPos(state: EditorState): number | null {
  if (textBoxAt(state)) return null;
  const { $from } = state.selection;
  return $from.depth > 0 ? $from.before(1) : $from.pos;
}

/**
 * Insert ▸ Text Box: one of the built-in boxes, anchored to the block the
 * cursor is in, its placeholder text selected to type over.
 */
export function insertTextBox(design: TextBoxDesign): Command {
  return (state, dispatch) => {
    const at = anchorPos(state);
    if (at === null) return false;
    if (dispatch) {
      const { box, paragraph, marks, text } = DESIGNS[design];
      const column = textWidth(docAttrs(state.doc).page);
      const paragraphs = text.map((line) =>
        schema.nodes.paragraph.create({ props: paragraph ?? {} }, schema.text(line, marks)),
      );
      const node = newTextBox(state, box(column), paragraphs);
      const tr = state.tr.insert(at, node);
      // From the start of the first paragraph's text to the end of the last's.
      tr.setSelection(TextSelection.create(tr.doc, at + 2, at + node.nodeSize - 2));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/** Escape in a text box selects the box, as in Word. */
export const selectTextBox: Command = (state, dispatch) => {
  const found = textBoxAt(state);
  if (!found || state.selection instanceof NodeSelection) return false;
  dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, found.pos)));
  return true;
};
