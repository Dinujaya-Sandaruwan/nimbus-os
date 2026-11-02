import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';

/** Whether the document has the keyboard, as its focus and blur events say. */
export const focusKey = new PluginKey<boolean>('writerFocus');

/**
 * Tells the state whether the document has the keyboard, once the event
 * is over: a dialog opened by a key takes the focus mid-dispatch, when a
 * transaction sent at once would be lost to the one still being applied.
 */
function tellFocus(view: EditorView) {
  queueMicrotask(() => {
    if (view.isDestroyed) return;
    const focused = view.hasFocus();
    if (focusKey.getState(view.state) !== focused)
      view.dispatch(view.state.tr.setMeta(focusKey, focused).setMeta('addToHistory', false));
  });
  return false;
}

/** The selection painted in grey while the document hasn't the keyboard. */
export function inactiveSelection(state: EditorState): DecorationSet {
  const { from, to, empty, ranges } = state.selection;
  // Several pieces are painted by the multiple selection's own plugin.
  if (focusKey.getState(state) || empty || ranges.length > 1) return DecorationSet.empty;
  return DecorationSet.create(state.doc, [
    Decoration.inline(from, to, { class: 'w-inactive-selection' }),
  ]);
}

/**
 * Keeps the selection showing, in grey as Word shows it, while a dialog
 * or pane has the keyboard: the text Find Next found, or the text the
 * Font dialog is about to change.
 */
export function inactiveSelectionPlugin(): Plugin<boolean> {
  return new Plugin<boolean>({
    key: focusKey,
    state: {
      init: () => false,
      apply: (tr, focused) => (tr.getMeta(focusKey) as boolean | undefined) ?? focused,
    },
    props: {
      decorations: inactiveSelection,
      handleDOMEvents: {
        focus: tellFocus,
        blur: tellFocus,
      },
    },
  });
}
