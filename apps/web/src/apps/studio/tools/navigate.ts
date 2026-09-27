/**
 * Hand, Zoom and Eyedropper: tools that look rather than change.
 */
import type { RGB } from '../engine/color';
import { renderDocument, renderLayer } from '../engine/composite';
import { rectFromPoints, type Point } from '../engine/pixels';
import { activeLayer, type Studio } from '../state/store';
import { clampZoom, stepZoom, zoomAt, type View } from '../state/view';
import type { Tool, ToolApi, ToolPointer } from './types';

/** Drags the view; shared with the space bar. */
export function panSession(api: ToolApi, start: ToolPointer) {
  const from = api.store.getState().view;
  return {
    move: (p: ToolPointer) =>
      api.store.getState().setView({
        ...from,
        x: from.x + p.screen.x - start.screen.x,
        y: from.y + p.screen.y - start.screen.y,
      }),
  };
}

export const hand: Tool = {
  cursor: () => 'grab',
  down: panSession,
};

/** The view that fits `rect` (document coordinates) into the viewport. */
function viewOnto(
  api: ToolApi,
  rect: { x: number; y: number; width: number; height: number },
): View {
  const viewport = api.viewport();
  const zoom = clampZoom(Math.min(viewport.width / rect.width, viewport.height / rect.height));
  return {
    zoom,
    x: viewport.width / 2 - (rect.x + rect.width / 2) * zoom,
    y: viewport.height / 2 - (rect.y + rect.height / 2) * zoom,
  };
}

export const zoom: Tool = {
  cursor: (_state, pointer) => (pointer?.alt ? 'zoom-out' : 'zoom-in'),
  down: (api, start) => {
    const { store } = api;
    return {
      move: (p) => {
        store.getState().setInteraction({
          kind: 'zoom-box',
          rect: rectFromPoints(start.point, p.point),
        });
      },
      up: (p) => {
        const state = store.getState();
        const box = state.interaction?.kind === 'zoom-box' ? state.interaction.rect : null;
        state.setInteraction(null);
        const screenDistance = Math.hypot(p.screen.x - start.screen.x, p.screen.y - start.screen.y);
        if (box && screenDistance > 4 && box.width > 0 && box.height > 0) {
          state.setView(viewOnto(api, box));
          return;
        }
        const view = state.view;
        state.setView(zoomAt(view, stepZoom(view.zoom, p.alt ? -1 : 1), p.screen));
      },
      cancel: () => store.getState().setInteraction(null),
    };
  },
};

/* ---------------------------------------------------------- eyedropper */

/** The average colour of a square around a point. */
export function sampleColor(state: Studio, at: Point, size: number, all: boolean): RGB | null {
  const { doc } = state;
  const half = Math.floor(size / 2);
  const cx = Math.floor(at.x);
  const cy = Math.floor(at.y);
  if (cx < 0 || cy < 0 || cx >= doc.width || cy >= doc.height) return null;
  const x0 = Math.max(0, cx - half);
  const y0 = Math.max(0, cy - half);
  const rect = {
    x: x0,
    y: y0,
    width: Math.min(doc.width, cx + half + 1) - x0,
    height: Math.min(doc.height, cy + half + 1) - y0,
  };
  const layer = activeLayer(state);
  const pixels = all || !layer ? renderDocument(doc, { rect }) : renderLayer(doc, layer, rect);
  let r = 0;
  let g = 0;
  let b = 0;
  let weight = 0;
  for (let i = 0; i < pixels.data.length; i += 4) {
    const a = (pixels.data[i + 3] ?? 0) / 255;
    r += (pixels.data[i] ?? 0) * a;
    g += (pixels.data[i + 1] ?? 0) * a;
    b += (pixels.data[i + 2] ?? 0) * a;
    weight += a;
  }
  if (weight === 0) return null;
  return { r: Math.round(r / weight), g: Math.round(g / weight), b: Math.round(b / weight) };
}

export const eyedropper: Tool = {
  cursor: () => 'crosshair',
  down: (api, start) => {
    const { store } = api;
    const pick = (p: ToolPointer): void => {
      const state = store.getState();
      const { sample, sampleAll } = state.settings.eyedropper;
      const color = sampleColor(state, p.point, sample, sampleAll);
      if (!color) return;
      state.setColors(start.alt ? { background: color } : { foreground: color });
    };
    pick(start);
    return { move: pick };
  },
};
