/**
 * Zooming and fitting the view.
 */
import type { StudioStore } from '../state/store';
import { centred, fitView, stepZoom, zoomAt, type Size } from '../state/view';

export interface ViewContext {
  store: StudioStore;
  viewport: () => Size;
}

const middle = (size: Size) => ({ x: size.width / 2, y: size.height / 2 });

export function zoomStep(ctx: ViewContext, direction: 1 | -1): void {
  const { view, setView } = ctx.store.getState();
  setView(zoomAt(view, stepZoom(view.zoom, direction), middle(ctx.viewport())));
}

export function zoomTo(ctx: ViewContext, zoom: number): void {
  const { view, setView } = ctx.store.getState();
  setView(zoomAt(view, zoom, middle(ctx.viewport())));
}

export function fitOnScreen(ctx: ViewContext): void {
  const { doc, setView } = ctx.store.getState();
  setView(fitView(doc, ctx.viewport(), true));
}

export function actualPixels(ctx: ViewContext): void {
  const { doc, setView } = ctx.store.getState();
  setView(centred(doc, ctx.viewport(), 1));
}
