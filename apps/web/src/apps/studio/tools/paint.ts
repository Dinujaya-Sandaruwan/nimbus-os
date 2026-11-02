/**
 * The painting tools: brush, pencil, eraser, clone stamp, spot healing and
 * the retouching brushes. They all lay a stroke into a coverage buffer and
 * turn it into pixels with a painter (see engine/paint.ts).
 */
import {
  DEFAULT_DYNAMICS,
  smoothPoint,
  StrokeMask,
  type BrushDynamics,
  type BrushTip,
  type StrokePoint,
} from '../engine/brush';
import { renderDocument } from '../engine/composite';
import { gaussianBlur } from '../engine/filters/blur';
import { sharpen } from '../engine/filters/sharpen';
import { spotHeal } from '../engine/heal';
import { createMask } from '../engine/mask';
import {
  applyStroke,
  lazyFilter,
  smudgeDab,
  spongeCopy,
  toneCopy,
  type Painter,
  type PaintOptions,
} from '../engine/paint';
import { clonePixels, keepMasked, type Pixels, type Point, type Rect } from '../engine/pixels';
import type { StudioStore } from '../state/store';
import type { BrushSettings, ToolId } from '../state/tools';
import { maskGrey, paintTarget, type PaintTarget } from './target';
import { notify, type Tool, type ToolApi, type ToolPointer, type ToolSession } from './types';

/** Where the last stroke ended, for Shift-click straight lines. */
const lastPoints = new WeakMap<StudioStore, Point>();

const point = (p: ToolPointer): StrokePoint => ({ ...p.point, pressure: p.pressure });

interface StrokeSetup {
  tip: BrushTip;
  dynamics: BrushDynamics;
  painter: Painter;
  options: PaintOptions;
  smoothing: number;
  label: string;
}

/** Follows the pointer, laying the stroke and showing it as it goes. */
function stroke(
  api: ToolApi,
  target: PaintTarget,
  setup: StrokeSetup,
  start: ToolPointer,
  finish?: (result: Pixels, mask: StrokeMask) => Pixels,
): ToolSession {
  const { store } = api;
  // Its own handle on the buffer: undo can hollow the layer's Pixels object.
  const original = { ...target.pixels };
  const result = clonePixels(original);
  const mask = new StrokeMask(
    original.width,
    original.height,
    target.x,
    target.y,
    setup.tip,
    setup.dynamics,
    store.getState().doc.selection,
    Math.floor(Math.random() * 1e9),
  );
  const add = (p: StrokePoint): void => {
    mask.lineTo(p);
    const dirty = mask.takeDirty();
    if (!dirty) return;
    applyStroke(original, result, mask, dirty, setup.painter, setup.options);
    target.show(result, dirty);
  };
  const from = lastPoints.get(store);
  if (start.shift && from) add({ ...from, pressure: start.pressure });
  let last = point(start);
  add(last);
  return {
    move: (p) => {
      last = setup.smoothing > 0 ? smoothPoint(last, point(p), setup.smoothing) : point(p);
      add(last);
    },
    up: () => {
      lastPoints.set(store, { x: last.x, y: last.y });
      target.finish(finish ? finish(result, mask) : result, setup.label);
    },
    cancel: () => store.getState().clearPreview(),
  };
}

const tipOf = (size: number, hardness: number, spacing = 0.1): BrushTip => ({
  size,
  hardness,
  spacing,
  angle: 0,
  roundness: 1,
});

function brushSetup(
  settings: BrushSettings,
  painter: Painter,
  target: PaintTarget,
  label: string,
  aliased = false,
): StrokeSetup {
  return {
    tip: tipOf(settings.size, aliased ? 1 : settings.hardness, aliased ? 0.05 : 0.1),
    dynamics: {
      ...DEFAULT_DYNAMICS,
      flow: settings.flow,
      pressureSize: settings.pressure,
      aliased,
    },
    painter,
    options: { opacity: settings.opacity, preserveAlpha: target.preserveAlpha },
    smoothing: settings.smoothing,
    label,
  };
}

const colorPainter = (target: PaintTarget, color: Painter & { kind: 'color' }): Painter =>
  target.isMask ? { ...color, color: maskGrey(color.color), mode: 'normal' } : color;

/** The circle-cursor tools show their brush outline instead of a cursor. */
const brushCursor = (): string => 'none';

function paintTool(tool: 'brush' | 'pencil', label: string): Tool {
  return {
    cursor: brushCursor,
    down: (api, pointer) => {
      const target = paintTarget(api);
      if (!target) return null;
      const state = api.store.getState();
      const settings = state.settings[tool];
      const painter = colorPainter(target, {
        kind: 'color',
        color: state.foreground,
        mode: settings.mode,
      });
      return stroke(
        api,
        target,
        brushSetup(settings, painter, target, label, tool === 'pencil'),
        pointer,
      );
    },
  };
}

const eraser: Tool = {
  cursor: brushCursor,
  down: (api, pointer) => {
    const target = paintTarget(api);
    if (!target) return null;
    const state = api.store.getState();
    // On a mask, erasing paints the background colour, as in Photoshop.
    const painter: Painter = target.isMask
      ? { kind: 'color', color: maskGrey(state.background), mode: 'normal' }
      : { kind: 'erase' };
    const setup = brushSetup(state.settings.eraser, painter, target, 'Eraser');
    if (target.preserveAlpha && !target.isMask) {
      // Transparency is locked: erase to the background colour instead.
      setup.painter = { kind: 'color', color: state.background, mode: 'normal' };
    }
    return stroke(api, target, setup, pointer);
  },
};

/* ---------------------------------------------------------- clone stamp */

/** The distance from where the stroke paints to where it samples. */
const cloneOffsets = new WeakMap<StudioStore, { source: Point; offset: Point }>();

const clone: Tool = {
  cursor: brushCursor,
  down: (api, pointer) => {
    const { store } = api;
    const state = store.getState();
    if (pointer.alt) {
      store.getState().set({ cloneSource: pointer.point });
      cloneOffsets.delete(store);
      notify(api, 'Clone source set. Paint to copy from it.');
      return null;
    }
    const source = state.cloneSource;
    if (!source) {
      notify(api, 'Alt-click to set where to clone from.');
      return null;
    }
    const target = paintTarget(api);
    if (!target) return null;
    const settings = state.settings.clone;
    let offset = { x: source.x - pointer.point.x, y: source.y - pointer.point.y };
    const kept = cloneOffsets.get(store);
    if (settings.aligned && kept?.source === source) offset = kept.offset;
    cloneOffsets.set(store, { source, offset });
    // Sample the buffer as it is now (or everything visible).
    const sample = settings.sampleAll
      ? { pixels: renderDocument(state.doc), x: 0, y: 0 }
      : { pixels: target.pixels, x: target.x, y: target.y };
    const painter: Painter = {
      kind: 'source',
      pixels: sample.pixels,
      x: Math.round(sample.x - target.x - offset.x),
      y: Math.round(sample.y - target.y - offset.y),
      mode: settings.mode,
    };
    return stroke(api, target, brushSetup(settings, painter, target, 'Clone Stamp'), pointer);
  },
};

/* --------------------------------------------------------- spot healing */

const spotHealing: Tool = {
  cursor: brushCursor,
  down: (api, pointer) => {
    const target = paintTarget(api);
    if (!target) return null;
    if (target.isMask) {
      notify(api, 'Spot healing works on pixels, not masks.');
      return null;
    }
    const { size, hardness } = api.store.getState().settings.heal;
    const selection = api.store.getState().doc.selection;
    const setup: StrokeSetup = {
      tip: tipOf(size, hardness),
      dynamics: { ...DEFAULT_DYNAMICS, pressureSize: false },
      // Shown while painting: a dark wash over the area to heal.
      painter: { kind: 'color', color: { r: 40, g: 40, b: 40 }, mode: 'normal' },
      options: { opacity: 0.5, preserveAlpha: true },
      smoothing: 0,
      label: 'Spot Healing Brush',
    };
    return stroke(api, target, setup, pointer, (_shown, mask) => {
      const area = createMask(mask.width, mask.height);
      for (let i = 0; i < area.data.length; i++) {
        area.data[i] = (mask.data[i] ?? 0) > 0.02 ? 255 : 0;
      }
      const healed = spotHeal(target.pixels, area);
      if (target.preserveAlpha) {
        for (let i = 3; i < healed.data.length; i += 4) healed.data[i] = target.pixels.data[i] ?? 0;
      }
      return selection ? keepMasked(target.pixels, healed, selection, target.x, target.y) : healed;
    });
  },
};

/* ------------------------------------------------------ retouch brushes */

type FilteredTool = 'blur' | 'sharpen' | 'dodge' | 'burn' | 'sponge';

const FILTERED_LABELS: Record<FilteredTool, string> = {
  blur: 'Blur Tool',
  sharpen: 'Sharpen Tool',
  dodge: 'Dodge Tool',
  burn: 'Burn Tool',
  sponge: 'Sponge Tool',
};

function filteredTool(tool: FilteredTool): Tool {
  return {
    cursor: brushCursor,
    down: (api, pointer) => {
      const target = paintTarget(api);
      if (!target) return null;
      const { settings } = api.store.getState();
      const original = target.pixels;
      let copy: ReturnType<typeof lazyFilter>;
      let size: number;
      let hardness: number;
      let opacity = 1;
      if (tool === 'blur' || tool === 'sharpen') {
        ({ size, hardness } = settings.retouch);
        opacity = settings.retouch.strength;
        const sigma = 1.5 + opacity * 4;
        const strong = opacity > 0.6;
        copy =
          tool === 'blur'
            ? lazyFilter(original, Math.ceil(sigma * 3) + 1, (part) => gaussianBlur(part, sigma))
            : lazyFilter(original, 6, (part) => sharpen(part, strong));
      } else if (tool === 'sponge') {
        ({ size, hardness } = settings.sponge);
        const { saturate, flow } = settings.sponge;
        copy = lazyFilter(original, 0, (part) => spongeCopy(part, saturate, flow));
      } else {
        ({ size, hardness } = settings.tone);
        const { range, exposure } = settings.tone;
        const lighten = tool === 'dodge';
        copy = lazyFilter(original, 0, (part) => toneCopy(part, lighten, range, exposure));
      }
      const setup: StrokeSetup = {
        tip: tipOf(size, hardness),
        dynamics: { ...DEFAULT_DYNAMICS, flow: 0.35 },
        painter: { kind: 'filtered', ...copy },
        options: { opacity, preserveAlpha: target.preserveAlpha },
        smoothing: 0.1,
        label: FILTERED_LABELS[tool],
      };
      return stroke(api, target, setup, pointer);
    },
  };
}

/** Puts back `original` where the selection doesn't reach, within `rect`. */
function restoreOutside(
  original: Pixels,
  result: Pixels,
  target: PaintTarget,
  selection: { width: number; height: number; data: Uint8Array } | null,
  rect: Rect,
): void {
  const { width } = original;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const i = (y * width + x) * 4;
      if (target.preserveAlpha) result.data[i + 3] = original.data[i + 3] ?? 0;
      if (!selection) continue;
      const sx = x + target.x;
      const sy = y + target.y;
      const inside =
        sx >= 0 && sy >= 0 && sx < selection.width && sy < selection.height
          ? (selection.data[sy * selection.width + sx] ?? 0) / 255
          : 0;
      if (inside >= 1) continue;
      for (let c = 0; c < 4; c++) {
        const a = original.data[i + c] ?? 0;
        result.data[i + c] = a + ((result.data[i + c] ?? 0) - a) * inside;
      }
    }
  }
}

const smudge: Tool = {
  cursor: brushCursor,
  down: (api, pointer) => {
    const target = paintTarget(api);
    if (!target) return null;
    const { store } = api;
    const { size, hardness, strength } = store.getState().settings.retouch;
    const selection = store.getState().doc.selection;
    const original = target.pixels;
    const result = clonePixels(original);
    const radius = size / 2;
    const toBuffer = (p: Point): Point => ({ x: p.x - target.x, y: p.y - target.y });
    let last = toBuffer(pointer.point);
    const step = Math.max(1, size * 0.08);
    const reach = Math.ceil(radius) + 2;
    const move = (p: ToolPointer): void => {
      const to = toBuffer(p.point);
      const length = Math.hypot(to.x - last.x, to.y - last.y);
      if (length < step) return;
      const steps = Math.floor(length / step);
      const from = last;
      const at = (i: number): Point => {
        const t = (i * step) / length;
        return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      };
      for (let i = 1; i <= steps; i++)
        smudgeDab(result, at(i - 1), at(i), radius, hardness, strength);
      const end = at(steps);
      const left = Math.max(0, Math.floor(Math.min(last.x, to.x) - reach));
      const top = Math.max(0, Math.floor(Math.min(last.y, to.y) - reach));
      const rect = {
        x: left,
        y: top,
        width: Math.min(original.width, Math.ceil(Math.max(last.x, to.x) + reach)) - left,
        height: Math.min(original.height, Math.ceil(Math.max(last.y, to.y) + reach)) - top,
      };
      last = end;
      if (rect.width <= 0 || rect.height <= 0) return;
      restoreOutside(original, result, target, selection, rect);
      target.show(result, rect);
    };
    return {
      move,
      up: () => target.finish(result, 'Smudge Tool'),
      cancel: () => store.getState().clearPreview(),
    };
  },
};

export const PAINT_TOOLS: Partial<Record<ToolId, Tool>> = {
  brush: paintTool('brush', 'Brush Tool'),
  pencil: paintTool('pencil', 'Pencil'),
  eraser,
  clone,
  'spot-heal': spotHealing,
  blur: filteredTool('blur'),
  sharpen: filteredTool('sharpen'),
  dodge: filteredTool('dodge'),
  burn: filteredTool('burn'),
  sponge: filteredTool('sponge'),
  smudge,
};
