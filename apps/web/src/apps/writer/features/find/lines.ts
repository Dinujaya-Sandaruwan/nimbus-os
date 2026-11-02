import type { EditorView } from 'prosemirror-view';

/** How far down a caret must sit, in pixels, to be on the next line. */
const LINE_SLOP = 1;

/**
 * Where each line of the document starts, as the view draws it: every
 * paragraph's lines in order, a paragraph in a table cell's among them.
 * Each line's end is found by halving, so a paragraph costs a few
 * measurements a line rather than one a character.
 */
export function lineStarts(view: EditorView): number[] {
  const starts: number[] = [];
  const top = (pos: number) => view.coordsAtPos(pos, 1).top;
  view.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const end = pos + 1 + node.content.size;
    let start = pos + 1;
    for (;;) {
      starts.push(start);
      const lineTop = top(start);
      let low = start + 1;
      let high = end + 1;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (top(mid) > lineTop + LINE_SLOP) high = mid;
        else low = mid + 1;
      }
      if (low > end) break;
      start = low;
    }
    return false;
  });
  return starts;
}
