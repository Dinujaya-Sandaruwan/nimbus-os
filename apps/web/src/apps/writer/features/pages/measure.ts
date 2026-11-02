import type { Node as PMNode } from 'prosemirror-model';
import { TableMap } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';

import { docAttrs } from '../../shared/model/document';
import { mergePara, resolveParagraphStyle } from '../../shared/model/resolve';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

import type { FlowBlock, FlowLine } from './paginate';

/**
 * Reads the natural layout of a Print Layout view: where each top-level
 * block and, on demand, each of its lines would sit if the document were
 * one endless page. Page breaks already in the DOM are taken back out: gaps
 * inside paragraphs are hidden while measuring, and blocks pushed down by a
 * margin say by how much in `data-page-shift`.
 */

/** Hides the gaps inside paragraphs while the view is measured. */
export const MEASURING_CLASS = 'w-measuring';
export const GAP_CLASS = 'w-page-gap';
/** The row standing in for a page's foot and head inside a table. */
export const ROW_GAP_CLASS = 'w-page-gap-row';

export interface MeasuredBlock extends FlowBlock {
  /** Document position before the block. */
  pos: number;
  node: PMNode;
  /** The document position where line `index` begins. */
  lineStart: (index: number) => number;
  /** What its `lines` are: a table's are rows. */
  kind?: 'row';
  /** A table's column widths at 100%, for its repeated header rows. */
  columns?: number[];
}

interface Line extends FlowLine {
  /** Client y of the line's text, to find its first position. */
  clientTop: number;
}

function paraProps(doc: PMNode, node: PMNode): ParaProps {
  const { styles } = docAttrs(doc);
  const attrs = node.attrs as { style: string; props: ParaProps };
  return mergePara(resolveParagraphStyle(styles, attrs.style).para, attrs.props);
}

/** Line boxes from the client rects of a paragraph's content. */
function lineBoxes(
  el: HTMLElement,
  toLocal: (clientY: number) => number,
  contentTop: number,
  contentBottom: number,
): Line[] {
  const rects: DOMRect[] = [];
  const range = document.createRange();
  const walk = (parent: Node) => {
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        range.selectNodeContents(child);
        for (const rect of range.getClientRects()) if (rect.height > 0) rects.push(rect);
      } else if (child instanceof HTMLElement) {
        if (child.classList.contains(GAP_CLASS)) continue;
        if (child.tagName === 'BR' || child.tagName === 'IMG' || !child.isContentEditable) {
          const rect = child.getBoundingClientRect();
          if (rect.height > 0) rects.push(rect);
        } else walk(child);
      }
    }
  };
  walk(el);
  rects.sort((a, b) => a.top - b.top);

  const lines: Line[] = [];
  for (const rect of rects) {
    const last = lines.at(-1);
    const top = toLocal(rect.top);
    const bottom = toLocal(rect.bottom);
    // A rect overlapping the line so far belongs to it.
    if (last && top < last.bottom - 1) {
      last.top = Math.min(last.top, top);
      last.bottom = Math.max(last.bottom, bottom);
      last.clientTop = Math.min(last.clientTop, rect.top);
    } else lines.push({ top, bottom, clientTop: rect.top });
  }
  // Line boxes meet halfway between one line's text and the next.
  return lines.map((line, k) => ({
    clientTop: line.clientTop,
    top: k === 0 ? contentTop : ((lines[k - 1]?.bottom ?? line.top) + line.top) / 2,
    bottom:
      k === lines.length - 1
        ? contentBottom
        : (line.bottom + (lines[k + 1]?.top ?? line.bottom)) / 2,
  }));
}

/** A footnote referred to in a block, and how tall it prints. */
interface Footnote {
  pos: number;
  height: number;
}

/** The footnotes referred to inside `node`, which sits at `pos`. */
function footnotesIn(node: PMNode, pos: number, height: (note: PMNode) => number): Footnote[] {
  const notes: Footnote[] = [];
  node.descendants((child, offset) => {
    if (child.type !== schema.nodes.footnote) return true;
    if (child.attrs.kind !== 'end') notes.push({ pos: pos + 1 + offset, height: height(child) });
    return false;
  });
  return notes;
}

/** Adds each footnote's height to the line its reference sits on. */
function placeFootnotes(
  view: EditorView,
  lines: Line[],
  notes: Footnote[],
  toLocal: (clientY: number) => number,
) {
  for (const note of notes) {
    const el = view.nodeDOM(note.pos);
    if (!(el instanceof HTMLElement)) continue;
    const rect = el.getBoundingClientRect();
    const y = toLocal((rect.top + rect.bottom) / 2);
    const line = lines.find((candidate) => y < candidate.bottom) ?? lines.at(-1);
    if (line) line.notes = (line.notes ?? 0) + note.height;
  }
}

/** The smallest position in the paragraph whose caret sits on or below `clientTop`. */
function firstPosAtOrBelow(view: EditorView, from: number, to: number, clientTop: number): number {
  let low = from;
  let high = to;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (view.coordsAtPos(mid, 1).top >= clientTop - 1) high = mid;
    else low = mid + 1;
  }
  return low;
}

/** A table's rows, as the lines it may break between, and its header rows to repeat. */
function measureRows(
  el: HTMLElement,
  node: PMNode,
  block: MeasuredBlock,
  toLocal: (clientY: number) => number,
  scale: number,
) {
  const rows = [...el.querySelectorAll<HTMLElement>(':scope > table > tbody > tr, :scope > tbody > tr')];
  const drawn = rows.filter((row) => !row.classList.contains(ROW_GAP_CLASS));
  if (drawn.length !== node.childCount || drawn.length < 2) return;
  const lines = drawn.map((row) => {
    const rect = row.getBoundingClientRect();
    return { top: toLocal(rect.top), bottom: toLocal(rect.bottom) };
  });
  block.lines = () => lines;
  block.kind = 'row';
  block.lineStart = (index) => {
    let at = block.pos + 1;
    for (let row = 0; row < index; row += 1) at += node.child(row).nodeSize;
    return at;
  };
  let headers = 0;
  while (headers < node.childCount - 1 && node.child(headers).attrs.header) headers += 1;
  const last = lines[headers - 1];
  if (!last || !lines[0] || last.bottom - lines[0].top <= 0) return;
  block.repeat = { rows: headers, height: last.bottom - lines[0].top };
  const widest = drawn.find((row) => row.children.length === TableMap.get(node).width);
  block.columns = widest
    ? [...widest.children].map((cell) => cell.getBoundingClientRect().width / scale)
    : [];
}

/** Runs `measure` with the gaps inside paragraphs taken out of the layout. */
export function whileMeasuring<T>(view: EditorView, measure: () => T): T {
  view.dom.classList.add(MEASURING_CLASS);
  try {
    return measure();
  } finally {
    view.dom.classList.remove(MEASURING_CLASS);
  }
}

/**
 * Measures the document's top-level blocks, inside `whileMeasuring`; their
 * lines are measured when first asked for. `scale` is the zoom the view is
 * drawn at, to turn client pixels back into CSS pixels. Given how tall a
 * footnote prints, each block and line says how much of its page the
 * footnotes referred to in it take.
 */
export function measureBlocks(
  view: EditorView,
  scale: number,
  footnoteHeight?: (note: PMNode) => number,
): MeasuredBlock[] {
  const { doc } = view.state;
  const origin = view.dom.getBoundingClientRect().top;
  let shifted = 0;
  const blocks: MeasuredBlock[] = [];
  const measure = (node: PMNode, pos: number) => {
    const el = view.nodeDOM(pos);
    if (!(el instanceof HTMLElement)) return;
    // A box floated or placed over the text takes no room in the column.
    const { position, float } = getComputedStyle(el);
    if (position === 'absolute' || float !== 'none') return;
    shifted += Number(el.dataset.pageShift ?? 0);
    const base = shifted;
    const toLocal = (clientY: number) => (clientY - origin) / scale - base;
    const rect = el.getBoundingClientRect();
    const top = toLocal(rect.top);
    const bottom = toLocal(rect.bottom);
    const block: MeasuredBlock = { pos, node, top, bottom, lineStart: () => pos + 1 };
    const notes = footnoteHeight ? footnotesIn(node, pos, footnoteHeight) : [];
    if (notes.length > 0) block.notes = notes.reduce((sum, note) => sum + note.height, 0);

    if (node.type.name === 'page_break') block.breakAfter = true;
    if (node.type.name === 'paragraph') {
      const props = paraProps(doc, node);
      block.keepNext = props.keepNext;
      block.keepLines = props.keepLines;
      block.pageBreakBefore = props.pageBreakBefore;
      block.widowControl = props.widowControl;
      let lines: Line[] | undefined;
      const measureLines = () => {
        if (lines) return lines;
        const style = getComputedStyle(el);
        const inset = (side: 'Top' | 'Bottom') =>
          parseFloat(style[`border${side}Width`]) + parseFloat(style[`padding${side}`]);
        lines = lineBoxes(el, toLocal, top + inset('Top'), bottom - inset('Bottom'));
        placeFootnotes(view, lines, notes, toLocal);
        return lines;
      };
      block.lines = measureLines;
      block.lineStart = (index) => {
        const line = measureLines()[index];
        if (index === 0 || !line) return pos + 1;
        return firstPosAtOrBelow(view, pos + 1, pos + 1 + node.content.size, line.clientTop);
      };
    }
    if (node.type.name === 'table') measureRows(el, node, block, toLocal, scale);
    blocks.push(block);
  };
  doc.forEach((node, pos) => {
    // A table of contents' entries run on across pages, as the paragraphs they are.
    if (node.type.name === 'toc') node.forEach((entry, offset) => measure(entry, pos + 1 + offset));
    else measure(node, pos);
  });
  return blocks;
}
