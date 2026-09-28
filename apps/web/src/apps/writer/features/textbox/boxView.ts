import type { Node as PMNode } from 'prosemirror-model';
import { NodeSelection } from 'prosemirror-state';
import type { EditorView, NodeView, ViewMutationRecord } from 'prosemirror-view';

import { boxDeclarations, type BoxAttrs } from '../../shared/model/box';
import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import { schema } from '../../shared/model/schema';
import { PX_PER_PT } from '../../shared/model/units';

import { HANDLES, placeBox, resized, type HandleDir } from './placeBox';

/** How far the pointer goes before a press on the frame becomes a drag, in pixels. */
const DRAG_START = 3;

const round = (value: number) => Math.round(value * 100) / 100;

function piece(className: string, data: Record<string, string>): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  el.contentEditable = 'false';
  Object.assign(el.dataset, data);
  return el;
}

/**
 * A text box as the view draws it: the schema's frame and body, placed
 * knowing the column's width, which the schema's rendering can't, so a
 * square-wrapped box nearer the right floats right. Its edges move it and
 * its handles size it, as a shape's do in Word.
 */
export class TextBoxView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  /** The frame properties this view set, so decorations' styles are left alone. */
  private frameKeys: string[] = [];

  constructor(
    private node: PMNode,
    private view: EditorView,
    private getPos: () => number | undefined,
  ) {
    this.dom = document.createElement('div');
    this.dom.className = 'w-textbox';
    this.contentDOM = document.createElement('div');
    this.contentDOM.className = 'w-textbox-body';
    this.dom.append(
      this.contentDOM,
      ...['top', 'right', 'bottom', 'left'].map((side) => piece('w-box-grip', { side })),
      ...HANDLES.map((dir) => piece('w-box-handle', { dir })),
    );
    this.dom.addEventListener('pointerdown', this.onPointerDown);
    this.render();
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }

  stopEvent(event: Event): boolean {
    return this.isFrame(event.target);
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    if (mutation.type === 'selection') return false;
    return !this.contentDOM.contains(mutation.target);
  }

  destroy(): void {
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
  }

  private get attrs(): BoxAttrs {
    return this.node.attrs as BoxAttrs;
  }

  private column(): number {
    return textWidth(docAttrs(this.view.state.doc).page);
  }

  private render(): void {
    const { frame, body } = boxDeclarations(this.attrs, this.column());
    this.setFrame(frame);
    this.dom.dataset.wrap = this.attrs.wrap;
    this.dom.style.translate = '';
    for (const [key, value] of Object.entries(body)) this.contentDOM.style.setProperty(key, value);
  }

  private setFrame(frame: Record<string, string>): void {
    for (const key of this.frameKeys) if (!(key in frame)) this.dom.style.removeProperty(key);
    for (const [key, value] of Object.entries(frame)) this.dom.style.setProperty(key, value);
    this.frameKeys = Object.keys(frame);
  }

  private isFrame(target: EventTarget | null): boolean {
    const part = target instanceof Element ? target.closest('.w-box-grip, .w-box-handle') : null;
    return part?.parentElement === this.dom;
  }

  private onPointerDown = (event: PointerEvent) => {
    const target = event.target;
    if (event.button !== 0 || !(target instanceof HTMLElement) || !this.isFrame(target)) return;
    const pos = this.getPos();
    if (pos === undefined) return;
    event.preventDefault();
    const { view } = this;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    view.focus();

    const dir = target.dataset.dir as HandleDir | undefined;
    const scale = view.dom.getBoundingClientRect().width / view.dom.offsetWidth || 1;
    const toPt = (px: number) => px / scale / PX_PER_PT;
    const rect = this.dom.getBoundingClientRect();
    const height = toPt(rect.height);
    const start = { x: event.clientX, y: event.clientY };
    let dragging = false;
    target.setPointerCapture(event.pointerId);

    const offset = (e: PointerEvent) => ({ dx: e.clientX - start.x, dy: e.clientY - start.y });
    const move = (e: PointerEvent) => {
      const { dx, dy } = offset(e);
      dragging ||= Math.abs(dx) > DRAG_START || Math.abs(dy) > DRAG_START;
      if (!dragging) return;
      if (dir) {
        const next = { ...this.attrs, ...resized(this.attrs, dir, toPt(dx), toPt(dy), height) };
        this.setFrame(boxDeclarations(next, this.column()).frame);
      } else this.dom.style.translate = `${dx / scale}px ${dy / scale}px`;
    };
    const up = (e: PointerEvent) => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      const at = this.getPos();
      const { dx, dy } = offset(e);
      if (!dragging || at === undefined || e.type === 'pointercancel') {
        this.render();
        return;
      }
      if (!dir) this.move(at, rect, dx, dy, scale);
      else if (
        !placeBox(
          at,
          resized(this.attrs, dir, toPt(dx), toPt(dy), height),
          null,
        )(view.state, view.dispatch)
      )
        this.render();
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  /**
   * Moves the box by `dx` and `dy` pixels. Dropped beside the block it's
   * anchored to, it only changes its offsets; dropped by another block, it
   * is anchored to that one. The text it leaves and joins reflows, so its
   * place there is measured once it's moved and its offset put right, in
   * the same undo step.
   */
  private move(pos: number, rect: DOMRect, dx: number, dy: number, scale: number): void {
    const { view } = this;
    const toPt = (px: number) => px / scale / PX_PER_PT;
    const x = round(this.attrs.x + toPt(dx));
    const top = rect.top + dy;
    const blocks: { pos: number; el: HTMLElement }[] = [];
    view.state.doc.forEach((child, offset) => {
      if (child.type === schema.nodes.text_box) return;
      const el = view.nodeDOM(offset);
      if (!(el instanceof HTMLElement)) return;
      blocks.push({ pos: offset, el });
    });
    const current = blocks.find((block) => block.pos > pos)?.pos;
    const target =
      blocks.find(({ el }) => el.getBoundingClientRect().bottom > top) ?? blocks.at(-1);
    if (!target || target.pos === current) {
      placeBox(pos, { x, y: round(this.attrs.y + toPt(dy)) }, null)(view.state, view.dispatch);
      return;
    }
    const origin =
      target.el.getBoundingClientRect().top -
      parseFloat(getComputedStyle(target.el).marginTop) * scale;
    placeBox(pos, { x, y: round(toPt(top - origin)) }, target.pos)(view.state, view.dispatch);
    for (let pass = 0; pass < 2; pass++) {
      const { selection } = view.state;
      if (!(selection instanceof NodeSelection)) return;
      const el = view.nodeDOM(selection.from);
      if (!(el instanceof HTMLElement)) return;
      const off = top - el.getBoundingClientRect().top;
      if (Math.abs(off) < 0.5) return;
      const y = round((selection.node.attrs as BoxAttrs).y + toPt(off));
      placeBox(selection.from, { y }, null)(view.state, view.dispatch);
    }
  }
}
