/**
 * Canvases that each show one rectangle of the emulated screen, one per
 * Linux window (and popup) on the page. The screen is never drawn whole:
 * each surface copies only the rows that changed within its rectangle.
 */
import type { SurfaceRect } from './types';
import type { V86ScreenLayer } from './v86-internals';

interface Surface {
  canvas: OffscreenCanvas;
  context: OffscreenCanvasRenderingContext2D;
  rect: SurfaceRect;
  /** Keeps its last picture, e.g. while its window is hidden in the guest. */
  frozen: boolean;
}

export class Surfaces {
  private readonly surfaces = new Map<number, Surface>();
  /** The whole screen as the emulator last drew it (it lives in emulator memory). */
  private image: ImageData | null = null;

  get size(): number {
    return this.surfaces.size;
  }

  attach(id: number, canvas: OffscreenCanvas, rect: SurfaceRect): void {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;
    const surface = { canvas, context, rect, frozen: false };
    this.surfaces.set(id, surface);
    this.fit(surface);
    this.redraw(surface);
  }

  /** Shows another rectangle, e.g. after its window moved or was resized. */
  move(id: number, rect: SurfaceRect): void {
    const surface = this.surfaces.get(id);
    if (!surface) return;
    const { x, y, width, height } = surface.rect;
    if (rect.x === x && rect.y === y && rect.width === width && rect.height === height) return;
    surface.rect = rect;
    if (surface.frozen) return;
    this.fit(surface);
    this.redraw(surface);
  }

  freeze(id: number, frozen: boolean): void {
    const surface = this.surfaces.get(id);
    if (!surface || surface.frozen === frozen) return;
    surface.frozen = frozen;
    if (frozen) return;
    this.fit(surface);
    this.redraw(surface);
  }

  detach(id: number): void {
    this.surfaces.delete(id);
  }

  clear(): void {
    this.surfaces.clear();
  }

  /** Draws what changed on the screen into the surfaces it touches. */
  draw(layers: V86ScreenLayer[]): void {
    for (const layer of layers) {
      this.image = layer.image_data;
      // Screen rows (and columns) the layer covers.
      const left = layer.screen_x;
      const top = layer.screen_y;
      const right = left + layer.buffer_width;
      const bottom = top + layer.buffer_height;
      for (const { context, rect, frozen } of this.surfaces.values()) {
        if (frozen) continue;
        const x0 = Math.max(left, rect.x);
        const y0 = Math.max(top, rect.y);
        const x1 = Math.min(right, rect.x + rect.width);
        const y1 = Math.min(bottom, rect.y + rect.height);
        if (x0 >= x1 || y0 >= y1) continue;
        const offsetX = layer.screen_x - layer.buffer_x;
        const offsetY = layer.screen_y - layer.buffer_y;
        context.putImageData(
          layer.image_data,
          offsetX - rect.x,
          offsetY - rect.y,
          x0 - offsetX,
          y0 - offsetY,
          x1 - x0,
          y1 - y0,
        );
      }
    }
  }

  private fit({ canvas, rect }: Surface) {
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }

  /** Fills a surface from the last full screen, without waiting for changes. */
  private redraw({ context, rect }: Surface) {
    const image = this.image;
    // The emulator replaces the image when its memory grows or the mode
    // changes; the next full redraw brings a fresh one.
    if (!image || image.data.byteLength === 0) return;
    const x0 = Math.max(0, rect.x);
    const y0 = Math.max(0, rect.y);
    const x1 = Math.min(image.width, rect.x + rect.width);
    const y1 = Math.min(image.height, rect.y + rect.height);
    if (x0 >= x1 || y0 >= y1) return;
    context.putImageData(image, -rect.x, -rect.y, x0, y0, x1 - x0, y1 - y0);
  }
}
