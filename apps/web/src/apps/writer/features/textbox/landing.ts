import { Selection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

import type { BoxAttrs } from '../../shared/model/box';
import { schema } from '../../shared/model/schema';
import { PX_PER_PT } from '../../shared/model/units';

/**
 * Placing a box where the pointer leaves it: which block it's anchored to,
 * and its offset from there, measured on the page as drawn.
 */

export interface DrawnBlock {
  pos: number;
  el: HTMLElement;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** How much the page is zoomed: screen pixels per CSS pixel. */
export function viewScale(view: EditorView): number {
  return view.dom.getBoundingClientRect().width / view.dom.offsetWidth || 1;
}

/** Screen pixels as points at `scale`. */
export const pxToPoints = (px: number, scale: number) => px / scale / PX_PER_PT;

/** The document's top-level blocks as drawn, in order, text boxes left out. */
export function topBlocks(view: EditorView): DrawnBlock[] {
  const blocks: DrawnBlock[] = [];
  view.state.doc.forEach((child, offset) => {
    if (child.type === schema.nodes.text_box) return;
    const el = view.nodeDOM(offset);
    if (el instanceof HTMLElement) blocks.push({ pos: offset, el });
  });
  return blocks;
}

/** The block a box whose top is at `top` goes before: the first reaching below it, or the last. */
export function blockAt(blocks: DrawnBlock[], top: number): DrawnBlock | undefined {
  return blocks.find(({ el }) => el.getBoundingClientRect().bottom > top) ?? blocks.at(-1);
}

/** Where a box anchored before `el` starts, less its offset: the top of the block's margin. */
export function blockOrigin(el: HTMLElement, scale: number): number {
  return el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).marginTop) * scale;
}

/**
 * Puts right the offset of the box at `pos` so its top is at `top`, once
 * the text around it has reflowed, keeping the selection. Run straight
 * after placing the box, it joins the same undo step.
 */
export function settleBox(view: EditorView, pos: number, top: number, scale: number): void {
  for (let pass = 0; pass < 2; pass++) {
    const node = view.state.doc.nodeAt(pos);
    const el = view.nodeDOM(pos);
    if (node?.type !== schema.nodes.text_box || !(el instanceof HTMLElement)) return;
    const off = top - el.getBoundingClientRect().top;
    if (Math.abs(off) < 0.5) return;
    const y = round((node.attrs as BoxAttrs).y + pxToPoints(off, scale));
    const { state } = view;
    const tr = state.tr.setNodeMarkup(pos, null, { ...node.attrs, y });
    view.dispatch(tr.setSelection(Selection.fromJSON(tr.doc, state.selection.toJSON())));
  }
}
