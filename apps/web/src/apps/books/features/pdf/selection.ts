/** Turning what's selected in a PDF's text layers into something a highlight can keep. */
import { mergeLines, rotateRect, type Rect } from './rects';

export interface SelectedPart {
  page: number;
  rects: Rect[];
  text: string;
}

export interface PageSelection {
  parts: SelectedPart[];
  /** The selection's first line and overall width on screen. */
  box: DOMRect;
  text: string;
}

/** A range's words, with line ends as spaces and words broken across lines put back together. */
export function readableText(root: ParentNode): string {
  let text = '';
  const walk = (node: Node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) text += child.textContent ?? '';
      else if (child.nodeName === 'BR') text += ' ';
      else walk(child);
    }
  };
  walk(root);
  return text
    .replace(/\s+/g, ' ')
    .replace(/(\p{L})- (\p{Ll})/gu, '$1$2')
    .trim();
}

function pagePart(pageElement: HTMLElement, range: Range, rotation: number): SelectedPart | null {
  const layer = pageElement.querySelector('[data-text-layer]');
  const page = Number(pageElement.dataset.page);
  if (!layer || !range.intersectsNode(layer) || !page) return null;
  const within = document.createRange();
  within.selectNodeContents(layer);
  if (range.compareBoundaryPoints(Range.START_TO_START, within) > 0) {
    within.setStart(range.startContainer, range.startOffset);
  }
  if (range.compareBoundaryPoints(Range.END_TO_END, within) < 0) {
    within.setEnd(range.endContainer, range.endOffset);
  }
  const box = pageElement.getBoundingClientRect();
  const rects: Rect[] = [];
  for (const rect of within.getClientRects()) {
    // Anything as tall as a good part of the page is the layer's own box, not a line of text.
    if (rect.width < 1 || rect.height < 1 || rect.height > box.height * 0.5) continue;
    const seen: Rect = [
      (rect.left - box.left) / box.width,
      (rect.top - box.top) / box.height,
      rect.width / box.width,
      rect.height / box.height,
    ];
    rects.push(rotateRect(seen, 360 - rotation));
  }
  if (rects.length === 0) return null;
  return { page, rects: mergeLines(rects), text: readableText(within.cloneContents()) };
}

/** What's selected inside `scroller`, one part per page, if anything is. */
export function readSelection(scroller: HTMLElement, rotation: number): PageSelection | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!scroller.contains(range.commonAncestorContainer)) return null;
  const parts: SelectedPart[] = [];
  for (const element of scroller.querySelectorAll<HTMLElement>('[data-page]')) {
    if (element.style.visibility === 'hidden') continue;
    const part = pagePart(element, range, rotation);
    if (part) parts.push(part);
  }
  if (parts.length === 0) return null;
  const whole = range.getBoundingClientRect();
  const first = range.getClientRects()[0] ?? whole;
  return {
    parts,
    box: new DOMRect(whole.left, first.top, whole.width, first.height),
    text: parts.map((part) => part.text).join(' '),
  };
}
