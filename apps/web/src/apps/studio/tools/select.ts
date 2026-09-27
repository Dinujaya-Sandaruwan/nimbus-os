/**
 * Selection tools: rectangular and elliptical marquees, lasso, polygonal
 * lasso and magic wand. Shift adds to the selection, Alt takes away, both
 * intersect; dragging inside the selection moves its outline.
 */
import { renderDocument, renderLayer } from '../engine/composite';
import {
  combineMasks,
  ellipseMask,
  isMaskEmpty,
  maskAt,
  polygonMask,
  rectMask,
  translateMask,
  type Mask,
} from '../engine/mask';
import { featherMask, magicWand } from '../engine/mask-ops';
import { rectFromPoints, type Point, type Rect } from '../engine/pixels';
import { activeLayer } from '../state/store';
import type { SelectionMode } from '../state/tools';
import type { Tool, ToolApi, ToolPointer, ToolSession } from './types';

/** How a new shape combines with the selection, from the modifier keys. */
export function modeFor(api: ToolApi, p: ToolPointer): SelectionMode {
  if (p.shift && p.alt) return 'intersect';
  if (p.shift) return 'add';
  if (p.alt) return 'subtract';
  return api.store.getState().settings.selection.mode;
}

/** Drops the soft edge when antialiasing is off. */
function hardEdge(mask: Mask): Mask {
  const data = mask.data.map((v) => (v >= 128 ? 255 : 0));
  return { ...mask, data };
}

/** Makes `shape` part of the selection as `mode` says, as a history step. */
export function applySelection(
  api: ToolApi,
  shape: Mask,
  mode: SelectionMode,
  label: string,
  soften = true,
): void {
  const state = api.store.getState();
  const { feather, antialias } = state.settings.selection;
  let mask = soften && !antialias ? hardEdge(shape) : shape;
  if (soften && feather > 0) mask = featherMask(mask, feather);
  const combined = combineMasks(state.doc.selection, mask, mode);
  const selection = isMaskEmpty(combined) ? null : combined;
  if (selection === null && state.doc.selection === null) return;
  state.commit(selection ? label : 'Deselect', { ...state.doc, selection });
}

export function deselect(api: ToolApi): void {
  const { doc, commit } = api.store.getState();
  if (doc.selection) commit('Deselect', { ...doc, selection: null });
}

const inSelection = (api: ToolApi, point: Point): boolean => {
  const { selection } = api.store.getState().doc;
  return selection !== null && maskAt(selection, Math.floor(point.x), Math.floor(point.y)) >= 128;
};

/** Drags the selection's outline (not the pixels) by whole pixels. */
function moveOutline(api: ToolApi, start: ToolPointer): ToolSession {
  const { store } = api;
  const { doc } = store.getState();
  const selection = doc.selection;
  const offset = (p: ToolPointer) => ({
    x: Math.round(p.point.x - start.point.x),
    y: Math.round(p.point.y - start.point.y),
  });
  return {
    move: (p) => {
      if (!selection) return;
      const { x, y } = offset(p);
      store.getState().showPreview({
        override: null,
        doc: { ...doc, selection: translateMask(selection, x, y) },
        rect: null,
      });
    },
    up: (p) => {
      const { x, y } = offset(p);
      if (!selection || (x === 0 && y === 0)) {
        store.getState().clearPreview();
        return;
      }
      store.getState().commit('Move Selection', {
        ...store.getState().doc,
        selection: translateMask(selection, x, y),
      });
    },
    cancel: () => store.getState().clearPreview(),
  };
}

/** A selection tool's drag: moves the outline, or draws a new shape. */
function selectionDown(
  draw: (api: ToolApi, start: ToolPointer, mode: SelectionMode) => ToolSession,
): Tool['down'] {
  return (api, start) => {
    const mode = modeFor(api, start);
    if (mode === 'replace' && !start.shift && !start.alt && inSelection(api, start.point)) {
      return moveOutline(api, start);
    }
    return draw(api, start, mode);
  };
}

const selectCursor: Tool['cursor'] = (state, p) => {
  if (!p) return 'crosshair';
  const { selection } = state.doc;
  if (
    !p.shift &&
    !p.alt &&
    selection &&
    maskAt(selection, Math.floor(p.point.x), Math.floor(p.point.y)) >= 128
  ) {
    return 'move';
  }
  return 'crosshair';
};

/* ------------------------------------------------------------ marquees */

/** The dragged box: Shift makes it square, Alt grows it from the middle. */
export function dragRect(
  start: ToolPointer,
  p: ToolPointer,
  square: boolean,
  centred: boolean,
): Rect {
  let dx = p.point.x - start.point.x;
  let dy = p.point.y - start.point.y;
  if (square) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || 1) * side;
    dy = Math.sign(dy || 1) * side;
  }
  const from = centred ? { x: start.point.x - dx, y: start.point.y - dy } : start.point;
  const to = { x: start.point.x + dx, y: start.point.y + dy };
  return rectFromPoints(from, to);
}

function marquee(ellipse: boolean): Tool {
  const label = ellipse ? 'Elliptical Marquee' : 'Rectangular Marquee';
  return {
    cursor: selectCursor,
    down: selectionDown((api, start, mode) => {
      const { store } = api;
      let rect: Rect | null = null;
      return {
        move: (p) => {
          // Modifiers held from the start pick the mode; pressed later, they shape the box.
          const next = dragRect(start, p, p.shift && !start.shift, p.alt && !start.alt);
          // Whole pixels for rectangles, so edges stay crisp.
          rect = ellipse
            ? next
            : {
                x: Math.round(next.x),
                y: Math.round(next.y),
                width: Math.round(next.x + next.width) - Math.round(next.x),
                height: Math.round(next.y + next.height) - Math.round(next.y),
              };
          store.getState().setInteraction({ kind: 'marquee', rect, ellipse });
        },
        up: () => {
          store.getState().setInteraction(null);
          const { doc } = store.getState();
          if (!rect || rect.width < 1 || rect.height < 1) {
            if (mode === 'replace') deselect(api);
            return;
          }
          const shape = ellipse
            ? ellipseMask(doc.width, doc.height, rect)
            : rectMask(doc.width, doc.height, rect);
          applySelection(api, shape, mode, label, ellipse);
        },
        cancel: () => store.getState().setInteraction(null),
      };
    }),
  };
}

/* -------------------------------------------------------------- lassos */

export const lasso: Tool = {
  cursor: selectCursor,
  down: selectionDown((api, start, mode) => {
    const { store } = api;
    const points: Point[] = [start.point];
    return {
      move: (p) => {
        const last = points[points.length - 1];
        if (last && Math.hypot(p.point.x - last.x, p.point.y - last.y) < 0.75) return;
        points.push(p.point);
        store.getState().setInteraction({ kind: 'lasso', points: [...points] });
      },
      up: () => {
        store.getState().setInteraction(null);
        const { doc } = store.getState();
        if (points.length < 3) {
          if (mode === 'replace') deselect(api);
          return;
        }
        applySelection(api, polygonMask(doc.width, doc.height, points), mode, 'Lasso');
      },
      cancel: () => store.getState().setInteraction(null),
    };
  }),
};

/** Modes of polygons being drawn, kept between clicks. */
const polygonModes = new WeakMap<object, SelectionMode>();

function closePolygon(api: ToolApi): void {
  const state = api.store.getState();
  const interaction = state.interaction;
  if (interaction?.kind !== 'polygon') return;
  state.setInteraction(null);
  if (interaction.points.length < 3) return;
  const mode = polygonModes.get(interaction.points) ?? 'replace';
  const { doc } = state;
  applySelection(
    api,
    polygonMask(doc.width, doc.height, interaction.points),
    mode,
    'Polygonal Lasso',
  );
}

export const polygonLasso: Tool = {
  cursor: selectCursor,
  down: (api, p) => {
    const { store } = api;
    const state = store.getState();
    const interaction = state.interaction;
    if (interaction?.kind !== 'polygon') {
      const mode = modeFor(api, p);
      if (mode === 'replace' && !p.shift && !p.alt && inSelection(api, p.point)) {
        return moveOutline(api, p);
      }
      const points = [p.point];
      polygonModes.set(points, mode);
      state.setInteraction({ kind: 'polygon', points, cursor: p.point });
      return null;
    }
    const first = interaction.points[0];
    const near =
      first &&
      Math.hypot(
        p.screen.x - (first.x * state.view.zoom + state.view.x),
        p.screen.y - (first.y * state.view.zoom + state.view.y),
      ) < 8;
    if (near) {
      closePolygon(api);
      return null;
    }
    const last = interaction.points[interaction.points.length - 1];
    const repeated = last && Math.hypot(p.point.x - last.x, p.point.y - last.y) < 0.5;
    const points = repeated ? interaction.points : [...interaction.points, p.point];
    polygonModes.set(points, polygonModes.get(interaction.points) ?? 'replace');
    state.setInteraction({ kind: 'polygon', points, cursor: p.point });
    // A double-click places its point, then closes the shape.
    if (p.detail >= 2) closePolygon(api);
    return null;
  },
  hover: (api, p) => {
    const state = api.store.getState();
    const interaction = state.interaction;
    if (interaction?.kind !== 'polygon') return;
    state.setInteraction({ ...interaction, cursor: p.point });
  },
  commit: closePolygon,
  cancel: (api) => api.store.getState().setInteraction(null),
  key: (api, event) => {
    const state = api.store.getState();
    const interaction = state.interaction;
    if (interaction?.kind !== 'polygon' || event.key !== 'Backspace') return false;
    const points = interaction.points.slice(0, -1);
    if (points.length === 0) {
      state.setInteraction(null);
      return true;
    }
    polygonModes.set(points, polygonModes.get(interaction.points) ?? 'replace');
    state.setInteraction({ ...interaction, points });
    return true;
  },
  deactivate: (api) => {
    if (api.store.getState().interaction?.kind === 'polygon') closePolygon(api);
  },
};

/* ---------------------------------------------------------- magic wand */

export const magicWandTool: Tool = {
  cursor: () => 'crosshair',
  down: (api, p) => {
    const state = api.store.getState();
    const { doc, settings } = state;
    const { tolerance, contiguous, sampleAll } = settings.wand;
    const x = Math.floor(p.point.x);
    const y = Math.floor(p.point.y);
    if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return null;
    const layer = activeLayer(state);
    const rect = { x: 0, y: 0, width: doc.width, height: doc.height };
    const pixels = sampleAll || !layer ? renderDocument(doc) : renderLayer(doc, layer, rect);
    const shape = magicWand(pixels, x, y, {
      tolerance,
      contiguous,
      antialias: settings.selection.antialias,
    });
    applySelection(api, shape, modeFor(api, p), 'Magic Wand');
    return null;
  },
};

export const SELECT_TOOLS = {
  'marquee-rect': marquee(false),
  'marquee-ellipse': marquee(true),
  lasso,
  'polygon-lasso': polygonLasso,
  'magic-wand': magicWandTool,
};
