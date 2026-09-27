/**
 * The Type tool: click for a line of text, drag for a paragraph box, or
 * click a type layer to edit it. The text is typed into an editor over
 * the canvas (ui/TextEditor) and drawn into the layer when committed.
 */
import {
  createTextLayer,
  findLayer,
  insertAbove,
  removeLayer,
  updateLayer,
  type Doc,
  type Layer,
  type TextLayer,
  type TextSpec,
} from '../engine/document';
import type { Point, Rect } from '../engine/pixels';
import { pointsToPixels, renderText } from '../io/text';
import type { Studio } from '../state/store';
import { dragRect } from './select';
import type { Tool, ToolApi } from './types';

type TextEdit = Extract<NonNullable<Studio['interaction']>, { kind: 'text' }>;

/** Past this many pixels a drag makes a paragraph box rather than a click. */
const DRAG = 4;

export function editingText(state: Pick<Studio, 'interaction'>): TextEdit | null {
  return state.interaction?.kind === 'text' ? state.interaction : null;
}

/** Where the first line's baseline sits below the anchor. */
export function baselineOffset(
  spec: Pick<TextSpec, 'size' | 'lineHeight'>,
  resolution: number,
): number {
  const px = pointsToPixels(spec.size, resolution);
  return (px * spec.lineHeight - px) / 2 + px * 0.8;
}

/** New type in the tool's settings and the foreground colour. */
export function textFromSettings(
  state: Pick<Studio, 'settings' | 'foreground'>,
  at: Point,
  boxWidth: number | null,
): TextSpec {
  const { font, size, weight, italic, align, antialias } = state.settings.text;
  return {
    text: '',
    font,
    size,
    weight,
    italic,
    underline: false,
    color: state.foreground,
    align,
    lineHeight: 1.2,
    tracking: 0,
    x: at.x,
    y: at.y,
    boxWidth,
    antialias,
  };
}

/** The topmost visible type layer whose box holds the point. */
export function textLayerAt(layers: Layer[], point: Point): TextLayer | null {
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer?.visible) continue;
    if (layer.kind === 'group') {
      const inside = textLayerAt(layer.children, point);
      if (inside) return inside;
    } else if (
      layer.kind === 'text' &&
      point.x >= layer.x &&
      point.y >= layer.y &&
      point.x < layer.x + layer.pixels.width &&
      point.y < layer.y + layer.pixels.height
    ) {
      return layer;
    }
  }
  return null;
}

/** Opens the editor on new type, or on a type layer (hidden meanwhile). */
export function beginText(api: ToolApi, layerId: string | null, spec: TextSpec): void {
  const state = api.store.getState();
  state.setInteraction({ kind: 'text', layerId, spec });
  if (!layerId) {
    state.clearPreview();
    return;
  }
  const { doc } = state;
  state.showPreview({
    override: null,
    doc: {
      ...doc,
      activeId: layerId,
      layers: updateLayer(doc.layers, layerId, (l) => ({ ...l, visible: false })),
    },
    rect: null,
  });
}

/** Changes the type being edited, e.g. as it is typed. */
export function editText(api: ToolApi, patch: Partial<TextSpec>): void {
  const state = api.store.getState();
  const edit = editingText(state);
  if (edit) state.setInteraction({ ...edit, spec: { ...edit.spec, ...patch } });
}

const sameSpec = (a: TextSpec, b: TextSpec): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The document with the edit drawn into its layer. */
export function applyText(doc: Doc, edit: TextEdit): { doc: Doc; label: string } | null {
  const { spec, layerId } = edit;
  const existing = layerId ? findLayer(doc.layers, layerId) : null;
  const empty = spec.text.trim() === '';
  if (existing?.kind === 'text') {
    if (empty) {
      return {
        doc: { ...doc, layers: removeLayer(doc.layers, existing.id) },
        label: 'Delete Layer',
      };
    }
    if (sameSpec(existing.text, spec)) return null;
    const { pixels, x, y } = renderText(spec, doc.resolution);
    const fresh = createTextLayer(spec, pixels, x, y);
    // The name follows the text unless it was renamed.
    const named = createTextLayer(existing.text, existing.pixels, 0, 0).name === existing.name;
    const layers = updateLayer(doc.layers, existing.id, (l) => ({
      ...(l as TextLayer),
      text: spec,
      pixels,
      x,
      y,
      name: named ? fresh.name : l.name,
    }));
    return { doc: { ...doc, layers, activeId: existing.id }, label: 'Edit Type Layer' };
  }
  if (empty) return null;
  const { pixels, x, y } = renderText(spec, doc.resolution);
  const layer = createTextLayer(spec, pixels, x, y);
  return {
    doc: { ...doc, layers: insertAbove(doc.layers, layer, doc.activeId), activeId: layer.id },
    label: 'Type Tool',
  };
}

export function commitText(api: ToolApi): void {
  const state = api.store.getState();
  const edit = editingText(state);
  if (!edit) return;
  state.setInteraction(null);
  const result = applyText(state.doc, edit);
  if (result) state.commit(result.label, result.doc);
  else state.clearPreview();
}

export function cancelText(api: ToolApi): void {
  const state = api.store.getState();
  if (!editingText(state)) return;
  state.setInteraction(null);
  state.clearPreview();
}

export const textTool: Tool = {
  cursor: () => 'text',
  down: (api, start) => {
    const { store } = api;
    // A click away from the editor finishes the type, as in Photoshop.
    if (editingText(store.getState())) {
      commitText(api);
      return null;
    }
    const state = store.getState();
    const hit = textLayerAt(state.doc.layers, start.point);
    if (hit && !hit.locks.pixels) {
      beginText(api, hit.id, hit.text);
      return null;
    }
    let box: Rect | null = null;
    return {
      move: (p) => {
        const rect = dragRect(start, p, p.shift, p.alt);
        if (Math.max(rect.width, rect.height) * store.getState().view.zoom < DRAG) return;
        box = rect;
        store.getState().setInteraction({ kind: 'shape', rect });
      },
      up: () => {
        const fresh = store.getState();
        if (box) {
          const at = { x: Math.round(box.x), y: Math.round(box.y) };
          beginText(api, null, textFromSettings(fresh, at, Math.max(1, Math.round(box.width))));
          return;
        }
        // A click sets the first line's baseline.
        const spec = textFromSettings(fresh, start.point, null);
        const y = start.point.y - baselineOffset(spec, fresh.doc.resolution);
        beginText(api, null, { ...spec, x: Math.round(start.point.x), y: Math.round(y) });
      },
      cancel: () => store.getState().setInteraction(null),
    };
  },
  commit: commitText,
  cancel: cancelText,
  deactivate: commitText,
};
