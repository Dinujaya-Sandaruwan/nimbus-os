import { Plugin, PluginKey } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** Counts the transactions that asked to scroll to the selection. */
const scrollKey = new PluginKey<number>('writerScrollUnfocused');

/** Room left between the selection and the edge it's scrolled to, in pixels. */
const MARGIN = 32;

const scrolls = (element: Element) => /auto|scroll/.test(getComputedStyle(element).overflowY);

/** Scrolls each scrolling box around the view just enough to show the selection's head. */
function showHead(view: EditorView) {
  const caret = view.coordsAtPos(view.state.selection.head, 1);
  let top = caret.top;
  let bottom = caret.bottom;
  for (let box = view.dom.parentElement; box; box = box.parentElement) {
    if (!scrolls(box)) continue;
    const rect = box.getBoundingClientRect();
    const by =
      top < rect.top + MARGIN
        ? top - rect.top - MARGIN
        : bottom > rect.bottom - MARGIN
          ? bottom - rect.bottom + MARGIN
          : 0;
    const before = box.scrollTop;
    box.scrollTop += by;
    const moved = box.scrollTop - before;
    top -= moved;
    bottom -= moved;
  }
}

/**
 * ProseMirror scrolls to the selection only while the page's own selection
 * is in the document, so a step taken from a dialog, as Find Next, would
 * leave what it found out of sight. This scrolls to it then instead.
 */
export function scrollUnfocusedPlugin(): Plugin<number> {
  return new Plugin<number>({
    key: scrollKey,
    state: {
      init: () => 0,
      apply: (tr, count) => (tr.scrolledIntoView ? count + 1 : count),
    },
    view: () => ({
      update(view, previous) {
        if (scrollKey.getState(view.state) === scrollKey.getState(previous)) return;
        if (!view.hasFocus()) showHead(view);
      },
    }),
  });
}
