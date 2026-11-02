import type { Node as PMNode } from 'prosemirror-model';
import { NodeSelection } from 'prosemirror-state';
import type { EditorView, NodeView } from 'prosemirror-view';

import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import { pictureDeclarations, type PictureAttrs } from '../../shared/model/picture';
import { schema } from '../../shared/model/schema';
import { PX_PER_PT } from '../../shared/model/units';

import { resizedPicture, setPictureAt } from './pictureCommands';

const HANDLES = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
/** How far the pointer goes before a press on a floating picture becomes a move, in pixels. */
const DRAG_START = 3;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * A picture as the view draws it, knowing the column's width as the
 * schema's rendering can't. Its handles size it and, when it floats, its
 * middle moves it; a picture in line is dragged with the text, by the editor.
 */
export class PictureView implements NodeView {
  dom: HTMLElement;
  private readonly image: HTMLImageElement;
  /** The properties this view set, so they can be taken off again. */
  private frameKeys: string[] = [];
  private imageKeys: string[] = [];

  constructor(
    private node: PMNode,
    private readonly view: EditorView,
    private readonly getPos: () => number | undefined,
  ) {
    this.dom = document.createElement('span');
    this.dom.className = 'w-picture';
    const clip = document.createElement('span');
    clip.className = 'w-picture-clip';
    this.image = document.createElement('img');
    this.image.draggable = false;
    clip.append(this.image);
    this.dom.append(clip);
    for (const dir of HANDLES) {
      const handle = document.createElement('span');
      handle.className = 'w-picture-handle';
      handle.dataset.dir = dir;
      this.dom.append(handle);
    }
    this.dom.addEventListener('pointerdown', this.onPointerDown);
    this.render(this.attrs);
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render(this.attrs);
    return true;
  }

  stopEvent(event: Event): boolean {
    const onHandle = event.target instanceof Element && event.target.closest('.w-picture-handle');
    return Boolean(onHandle) || this.attrs.wrap !== 'inline';
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy(): void {
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
  }

  private get attrs(): PictureAttrs {
    return this.node.attrs as PictureAttrs;
  }

  private render(attrs: PictureAttrs): void {
    const column = textWidth(docAttrs(this.view.state.doc).page);
    const { frame, image } = pictureDeclarations(attrs, column);
    this.frameKeys = paint(this.dom, frame, this.frameKeys);
    this.imageKeys = paint(this.image, image, this.imageKeys);
    this.dom.dataset.wrap = attrs.wrap;
    this.dom.draggable = attrs.wrap === 'inline';
    if (this.image.getAttribute('src') !== attrs.src) this.image.src = attrs.src;
    this.image.alt = attrs.alt;
    if (attrs.title) this.image.title = attrs.title;
    else this.image.removeAttribute('title');
  }

  private select(pos: number): void {
    const { view } = this;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    view.focus();
  }

  private onPointerDown = (event: PointerEvent) => {
    const { target } = event;
    if (event.button !== 0 || !(target instanceof Element)) return;
    const pos = this.getPos();
    if (pos === undefined) return;
    const handle = target.closest<HTMLElement>('.w-picture-handle');
    if (!handle && this.attrs.wrap === 'inline') return;
    event.preventDefault();
    this.select(pos);

    const { attrs, view } = this;
    const scale = view.dom.getBoundingClientRect().width / view.dom.offsetWidth || 1;
    const toPt = (px: number) => px / scale / PX_PER_PT;
    const start = { x: event.clientX, y: event.clientY };
    const box = this.dom.getBoundingClientRect();
    const size = {
      width: attrs.width ?? toPt(box.width),
      height: attrs.height ?? toPt(box.height),
    };
    const dir = handle?.dataset.dir;
    let moving = false;
    let patch: Partial<PictureAttrs> | null = null;
    const capture = target instanceof HTMLElement ? target : this.dom;
    capture.setPointerCapture(event.pointerId);

    const onMove = (move: PointerEvent) => {
      const dx = move.clientX - start.x;
      const dy = move.clientY - start.y;
      if (dir) {
        const next = resizedPicture(size, dir, toPt(dx), toPt(dy), move.shiftKey);
        // Sizing from the top or left of a floating picture leaves the far edge where it was.
        patch = {
          ...next,
          ...(attrs.wrap !== 'inline' && dir.includes('w')
            ? { x: round(attrs.x + size.width - next.width) }
            : null),
          ...(attrs.wrap !== 'inline' && dir.includes('n')
            ? { y: round(attrs.y + size.height - next.height) }
            : null),
        };
        this.render({ ...attrs, ...patch });
        return;
      }
      if (!moving && Math.hypot(dx, dy) < DRAG_START) return;
      moving = true;
      this.dom.style.translate = `${String(dx / scale)}px ${String(dy / scale)}px`;
    };
    const finish = (commit: boolean, end: PointerEvent) => {
      capture.removeEventListener('pointermove', onMove);
      capture.removeEventListener('pointerup', onUp);
      capture.removeEventListener('pointercancel', onCancel);
      this.dom.style.translate = '';
      if (!commit) {
        this.render(attrs);
        return;
      }
      if (moving) {
        placePicture(view, pos, {
          left: box.left + end.clientX - start.x,
          top: box.top + end.clientY - start.y,
        });
      } else if (patch) {
        setPictureAt(pos, patch)(view.state, view.dispatch);
      }
    };
    const onUp = (up: PointerEvent) => finish(true, up);
    const onCancel = (cancel: PointerEvent) => finish(false, cancel);
    capture.addEventListener('pointermove', onMove);
    capture.addEventListener('pointerup', onUp);
    capture.addEventListener('pointercancel', onCancel);
  };
}

function paint(
  el: HTMLElement,
  styles: Record<string, string>,
  previous: readonly string[],
): string[] {
  for (const key of previous) if (!(key in styles)) el.style.removeProperty(key);
  for (const [key, value] of Object.entries(styles)) el.style.setProperty(key, value);
  return Object.keys(styles);
}

/**
 * Leaves a floating picture with its corner at `at` on the screen: anchored
 * to the paragraph it's now over, as Word moves a picture's anchor with it,
 * at whatever offset from there brings it to that spot.
 */
function placePicture(
  view: EditorView,
  pos: number,
  at: { left: number; top: number },
): void {
  const node = view.state.doc.nodeAt(pos);
  if (node?.type !== schema.nodes.image) return;
  const box = view.dom.getBoundingClientRect();
  const over = view.posAtCoords({
    left: Math.min(box.right - 1, Math.max(box.left + 1, at.left)),
    top: Math.min(box.bottom - 1, Math.max(box.top + 1, at.top)),
  });
  let current = pos;
  if (over) {
    const $over = view.state.doc.resolve(over.pos);
    const start = $over.parent.inlineContent ? $over.start() : null;
    const home = view.state.doc.resolve(pos);
    if (start !== null && start !== home.start()) {
      const tr = view.state.tr.delete(pos, pos + node.nodeSize);
      current = tr.mapping.map(start, -1);
      tr.insert(current, node);
      tr.setSelection(NodeSelection.create(tr.doc, current));
      view.dispatch(tr);
    }
  }
  // Twice over: the text may reflow around it the first time.
  for (let pass = 0; pass < 2; pass += 1) {
    const here = view.state.doc.nodeAt(current);
    const el = view.nodeDOM(current);
    if (here?.type !== schema.nodes.image || !(el instanceof HTMLElement)) return;
    const scale = box.width / view.dom.offsetWidth || 1;
    const rect = el.getBoundingClientRect();
    const attrs = here.attrs as PictureAttrs;
    const x = round(attrs.x + (at.left - rect.left) / scale / PX_PER_PT);
    const y = round(attrs.y + (at.top - rect.top) / scale / PX_PER_PT);
    if (Math.abs(x - attrs.x) < 0.5 && Math.abs(y - attrs.y) < 0.5) return;
    setPictureAt(current, { x, y })(view.state, view.dispatch);
  }
}
