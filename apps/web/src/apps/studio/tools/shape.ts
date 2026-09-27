/**
 * The Shape tool: drags rectangles, ellipses, polygons, stars and lines
 * onto shape layers of their own, which stay editable. Shift keeps them
 * even (or lines at 45°), Alt draws from the middle.
 */
import { createShapeLayer, insertAbove, type Doc, type ShapeSpec } from '../engine/document';
import type { Rect } from '../engine/pixels';
import { renderShape } from '../engine/shapes';
import type { Studio } from '../state/store';
import { snap45 } from './fill';
import { dragRect } from './select';
import type { Tool } from './types';

/** The shape the tool's settings and colours describe, filling `box`. */
export function shapeFromSettings(
  state: Pick<Studio, 'settings' | 'foreground' | 'background'>,
  box: Rect,
): ShapeSpec {
  const { type, fill, stroke, strokeWidth, radius, sides, inset } = state.settings.shape;
  const line = type === 'line';
  // With both on, the fill takes the foreground and the stroke the background.
  const strokeColor = fill && !line ? state.background : state.foreground;
  return {
    type,
    box,
    radius,
    sides,
    inset,
    rotation: 0,
    fill: fill && !line ? state.foreground : null,
    stroke: stroke || line ? strokeColor : null,
    strokeWidth: line ? Math.max(1, strokeWidth) : stroke ? strokeWidth : 0,
  };
}

/** The document with a new shape layer above the active one. */
export function withShape(doc: Doc, spec: ShapeSpec): Doc {
  const rendered = renderShape(spec);
  const layer = createShapeLayer(spec, rendered.pixels, rendered.x, rendered.y);
  return { ...doc, layers: insertAbove(doc.layers, layer, doc.activeId), activeId: layer.id };
}

export const shapeTool: Tool = {
  cursor: () => 'crosshair',
  down: (api, start) => {
    const { store } = api;
    let spec: ShapeSpec | null = null;
    return {
      move: (p) => {
        const state = store.getState();
        const line = state.settings.shape.type === 'line';
        let box: Rect;
        if (line) {
          const end = p.shift ? snap45(start.point, p.point) : p.point;
          box = {
            x: start.point.x,
            y: start.point.y,
            width: end.x - start.point.x,
            height: end.y - start.point.y,
          };
          if (Math.hypot(box.width, box.height) < 1) return;
        } else {
          box = dragRect(start, p, p.shift, p.alt);
          if (box.width < 1 || box.height < 1) return;
        }
        spec = shapeFromSettings(state, box);
        state.showPreview({ override: null, doc: withShape(state.doc, spec), rect: null });
      },
      up: () => {
        const state = store.getState();
        if (!spec) {
          state.clearPreview();
          return;
        }
        const name = spec.type.charAt(0).toUpperCase() + spec.type.slice(1);
        state.commit(`${name} Tool`, withShape(state.doc, spec));
      },
      cancel: () => store.getState().clearPreview(),
    };
  },
};
