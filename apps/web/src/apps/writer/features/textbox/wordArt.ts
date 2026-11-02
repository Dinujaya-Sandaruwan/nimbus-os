import { TextSelection, type Command } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

import { BOX_PADDING } from '../../shared/model/box';
import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import { patchMarks } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';
import { wordArtPatch, type WordArtStyle } from '../../shared/model/textEffects';

import { viewScale, pxToPoints } from './landing';
import { anchorPos, newTextBox, textBoxAt } from './textBox';

/**
 * Insert ▸ WordArt: a text box with no fill or outline, in front of the
 * text, holding large text in a WordArt style, as Word's WordArt shapes.
 */

/** Word's WordArt text: 36 point, and its placeholder. */
export const WORD_ART_SIZE = 36;
export const WORD_ART_TEXT = 'Your text here';

/** The text selected within one paragraph, which becomes the WordArt, or null. */
function selectedText(state: Parameters<Command>[0]): string | null {
  const { $from, $to, empty } = state.selection;
  if (empty || !$from.sameParent($to) || !$from.parent.isTextblock) return null;
  return state.doc.textBetween($from.pos, $to.pos) || null;
}

/**
 * Puts in WordArt before the block the cursor is in, centred across the
 * column; selected text moves into it, else the placeholder is selected to
 * type over.
 */
export function insertWordArt(style: WordArtStyle): Command {
  return (state, dispatch) => {
    const at = anchorPos(state);
    if (at === null) return false;
    if (dispatch) {
      const moved = selectedText(state);
      const text = moved ?? WORD_ART_TEXT;
      const marks = patchMarks([], { size: WORD_ART_SIZE, ...wordArtPatch(style) }, {});
      const paragraph = schema.nodes.paragraph.create(
        { props: { align: 'center', spaceAfter: 0 } },
        schema.text(text, marks),
      );
      const column = textWidth(docAttrs(state.doc).page);
      const node = newTextBox(
        state,
        { width: column, x: 0, wrap: 'front', fill: null, line: null },
        [paragraph],
      );
      const tr = state.tr;
      if (moved) tr.deleteSelection();
      tr.insert(at, node);
      tr.setSelection(TextSelection.create(tr.doc, at + 2, at + 2 + text.length));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/**
 * Shrinks the WordArt the selection is in to its text, centred in the
 * column, as Word sizes a WordArt shape to fit. Measured from the page, so
 * it runs straight after the WordArt goes in, in the same undo step.
 */
export function fitWordArt(view: EditorView): void {
  const found = textBoxAt(view.state);
  const paragraph = found && view.nodeDOM(found.pos + 1);
  if (!found || !(paragraph instanceof HTMLElement)) return;
  const range = document.createRange();
  range.selectNodeContents(paragraph);
  const text = pxToPoints(range.getBoundingClientRect().width, viewScale(view));
  const column = textWidth(docAttrs(view.state.doc).page);
  const width = Math.min(column, Math.ceil(text + 2 * BOX_PADDING.x + 2));
  const attrs = { ...found.node.attrs, width, x: Math.round(((column - width) / 2) * 100) / 100 };
  const tr = view.state.tr.setNodeMarkup(found.pos, null, attrs);
  view.dispatch(tr.setSelection(view.state.selection.map(tr.doc, tr.mapping)));
}
