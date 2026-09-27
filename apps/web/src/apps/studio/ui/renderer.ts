/**
 * Keeps a document-sized canvas showing the store's document, repainting
 * only what changed: the dirty rectangles tools report while they work,
 * and the difference between documents otherwise.
 */
import { renderDocument } from '../engine/composite';
import type { Doc } from '../engine/document';
import { unionRect, type Rect } from '../engine/pixels';
import { changedRect } from '../engine/dirty';
import type { Studio, StudioStore } from '../state/store';

const full = (doc: Doc): Rect => ({ x: 0, y: 0, width: doc.width, height: doc.height });

export class CanvasRenderer {
  /** The document the canvas shows, apart from any override. */
  private shown: Doc | null = null;
  /** Where the canvas shows a tool's override instead of `shown`. */
  private overridden: Rect | null = null;
  /** Areas tools said they changed since the last frame. */
  private hint: Rect | null = null;
  private frame = 0;
  private readonly unsubscribe: () => void;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly store: StudioStore,
    private readonly onPaint: () => void = () => undefined,
  ) {
    this.unsubscribe = store.subscribe((state, previous) => {
      if (state.preview.seq !== previous.preview.seq && state.preview.rect) {
        this.hint = unionRect(this.hint, state.preview.rect);
      }
      if (
        state.doc !== previous.doc ||
        state.preview !== previous.preview ||
        state.drawn !== previous.drawn
      ) {
        this.schedule();
      }
    });
    this.paint();
  }

  dispose(): void {
    this.unsubscribe();
    cancelAnimationFrame(this.frame);
  }

  private schedule(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.paint();
    });
  }

  /** Paints now, e.g. before reading the canvas. */
  flush(): void {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    this.paint();
  }

  private paint(): void {
    const state = this.store.getState();
    const target = state.preview.doc ?? state.doc;
    const override = state.preview.override;
    const hint = this.hint;
    this.hint = null;

    const shown = this.shown;
    if (shown?.width !== target.width || shown.height !== target.height) {
      this.canvas.width = target.width;
      this.canvas.height = target.height;
      this.shown = target;
      this.overridden = override ? full(target) : null;
      this.draw(state, target, full(target));
      return;
    }

    let rect: Rect | null = null;
    if (target !== shown) {
      if (state.drawn === target) {
        // A tool already drew this; only frames it hadn't shown yet are missing.
        rect = hint;
      } else if (state.preview.doc === target && hint) {
        rect = hint;
      } else {
        rect = changedRect(shown, target);
      }
    }
    if (override) {
      const area = hint ?? {
        x: override.x,
        y: override.y,
        width: override.pixels.width,
        height: override.pixels.height,
      };
      rect = unionRect(rect, area);
      this.overridden = unionRect(this.overridden, area);
    } else if (this.overridden) {
      if (state.drawn !== target) rect = unionRect(rect, this.overridden);
      this.overridden = null;
    }
    this.shown = target;
    if (rect) this.draw(state, target, rect);
  }

  private draw(state: Studio, doc: Doc, area: Rect): void {
    const x0 = Math.max(0, Math.floor(area.x));
    const y0 = Math.max(0, Math.floor(area.y));
    const x1 = Math.min(doc.width, Math.ceil(area.x + area.width));
    const y1 = Math.min(doc.height, Math.ceil(area.y + area.height));
    if (x1 <= x0 || y1 <= y0) return;
    const rect = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    const pixels = renderDocument(doc, { rect, override: state.preview.override });
    const ctx = this.canvas.getContext('2d');
    ctx?.putImageData(new ImageData(pixels.data, rect.width, rect.height), rect.x, rect.y);
    this.onPaint();
  }
}
