/**
 * The tools, how the toolbar groups them, and each tool's settings.
 */
import type { BlendMode } from '../engine/blend';
import type { ShapeType } from '../engine/document';
import { type GradientShape, type GradientStop } from '../engine/gradient';
import type { ToneRange } from '../engine/paint';

export type ToolId =
  | 'move'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'polygon-lasso'
  | 'magic-wand'
  | 'crop'
  | 'eyedropper'
  | 'spot-heal'
  | 'clone'
  | 'brush'
  | 'pencil'
  | 'eraser'
  | 'bucket'
  | 'gradient'
  | 'blur'
  | 'sharpen'
  | 'smudge'
  | 'dodge'
  | 'burn'
  | 'sponge'
  | 'text'
  | 'shape'
  | 'hand'
  | 'zoom';

export interface ToolInfo {
  id: ToolId;
  name: string;
  /** Single-letter shortcut; tools sharing one cycle with Shift. */
  key: string;
}

export const TOOLS: Record<ToolId, ToolInfo> = {
  move: { id: 'move', name: 'Move', key: 'V' },
  'marquee-rect': { id: 'marquee-rect', name: 'Rectangular Marquee', key: 'M' },
  'marquee-ellipse': { id: 'marquee-ellipse', name: 'Elliptical Marquee', key: 'M' },
  lasso: { id: 'lasso', name: 'Lasso', key: 'L' },
  'polygon-lasso': { id: 'polygon-lasso', name: 'Polygonal Lasso', key: 'L' },
  'magic-wand': { id: 'magic-wand', name: 'Magic Wand', key: 'W' },
  crop: { id: 'crop', name: 'Crop', key: 'C' },
  eyedropper: { id: 'eyedropper', name: 'Eyedropper', key: 'I' },
  'spot-heal': { id: 'spot-heal', name: 'Spot Healing Brush', key: 'J' },
  clone: { id: 'clone', name: 'Clone Stamp', key: 'S' },
  brush: { id: 'brush', name: 'Brush', key: 'B' },
  pencil: { id: 'pencil', name: 'Pencil', key: 'B' },
  eraser: { id: 'eraser', name: 'Eraser', key: 'E' },
  bucket: { id: 'bucket', name: 'Paint Bucket', key: 'G' },
  gradient: { id: 'gradient', name: 'Gradient', key: 'G' },
  blur: { id: 'blur', name: 'Blur', key: 'R' },
  sharpen: { id: 'sharpen', name: 'Sharpen', key: 'R' },
  smudge: { id: 'smudge', name: 'Smudge', key: 'R' },
  dodge: { id: 'dodge', name: 'Dodge', key: 'O' },
  burn: { id: 'burn', name: 'Burn', key: 'O' },
  sponge: { id: 'sponge', name: 'Sponge', key: 'O' },
  text: { id: 'text', name: 'Type', key: 'T' },
  shape: { id: 'shape', name: 'Shape', key: 'U' },
  hand: { id: 'hand', name: 'Hand', key: 'H' },
  zoom: { id: 'zoom', name: 'Zoom', key: 'Z' },
};

/** Toolbar slots; the first tool of each is shown until another is picked. */
export const TOOL_GROUPS: ToolId[][] = [
  ['move'],
  ['marquee-rect', 'marquee-ellipse'],
  ['lasso', 'polygon-lasso'],
  ['magic-wand'],
  ['crop'],
  ['eyedropper'],
  ['spot-heal'],
  ['brush', 'pencil'],
  ['clone'],
  ['eraser'],
  ['gradient', 'bucket'],
  ['blur', 'sharpen', 'smudge'],
  ['dodge', 'burn', 'sponge'],
  ['text'],
  ['shape'],
  ['hand'],
  ['zoom'],
];

export const groupOf = (tool: ToolId): ToolId[] =>
  TOOL_GROUPS.find((group) => group.includes(tool)) ?? [tool];

/** How a new selection combines with the one there is. */
export type SelectionMode = 'replace' | 'add' | 'subtract' | 'intersect';

export interface BrushSettings {
  size: number;
  hardness: number;
  opacity: number;
  flow: number;
  mode: BlendMode;
  smoothing: number;
  /** Pen pressure changes the size. */
  pressure: boolean;
}

export interface Settings {
  brush: BrushSettings;
  pencil: BrushSettings;
  eraser: BrushSettings;
  clone: BrushSettings & { aligned: boolean; sampleAll: boolean };
  heal: { size: number; hardness: number };
  /** Blur, sharpen and smudge. */
  retouch: { size: number; hardness: number; strength: number; sampleAll: boolean };
  tone: { size: number; hardness: number; exposure: number; range: ToneRange };
  sponge: { size: number; hardness: number; flow: number; saturate: boolean };
  selection: { mode: SelectionMode; feather: number; antialias: boolean };
  wand: { tolerance: number; contiguous: boolean; sampleAll: boolean };
  bucket: {
    tolerance: number;
    contiguous: boolean;
    sampleAll: boolean;
    opacity: number;
    mode: BlendMode;
  };
  gradient: {
    /** Null runs from the foreground to the background colour. */
    stops: GradientStop[] | null;
    shape: GradientShape;
    reverse: boolean;
    dither: boolean;
    opacity: number;
    mode: BlendMode;
  };
  move: { autoSelect: boolean; showTransform: boolean };
  crop: { deletePixels: boolean; ratio: number | null };
  eyedropper: { sample: 1 | 3 | 5 | 11; sampleAll: boolean };
  text: {
    font: string;
    size: number;
    weight: number;
    italic: boolean;
    align: 'left' | 'center' | 'right';
    antialias: boolean;
  };
  shape: {
    type: ShapeType;
    fill: boolean;
    stroke: boolean;
    strokeWidth: number;
    radius: number;
    sides: number;
    inset: number;
  };
}

const paint = (size: number, hardness: number): BrushSettings => ({
  size,
  hardness,
  opacity: 1,
  flow: 1,
  mode: 'normal',
  smoothing: 0.1,
  pressure: true,
});

export function defaultSettings(): Settings {
  return {
    brush: paint(30, 0.8),
    pencil: { ...paint(3, 1), smoothing: 0 },
    eraser: paint(40, 0.8),
    clone: { ...paint(40, 0.6), aligned: true, sampleAll: false },
    heal: { size: 30, hardness: 0.5 },
    retouch: { size: 40, hardness: 0.3, strength: 0.5, sampleAll: false },
    tone: { size: 60, hardness: 0.2, exposure: 0.5, range: 'midtones' },
    sponge: { size: 60, hardness: 0.2, flow: 0.5, saturate: false },
    selection: { mode: 'replace', feather: 0, antialias: true },
    wand: { tolerance: 32, contiguous: true, sampleAll: false },
    bucket: { tolerance: 32, contiguous: true, sampleAll: false, opacity: 1, mode: 'normal' },
    gradient: {
      stops: null,
      shape: 'linear',
      reverse: false,
      dither: true,
      opacity: 1,
      mode: 'normal',
    },
    move: { autoSelect: false, showTransform: false },
    crop: { deletePixels: true, ratio: null },
    eyedropper: { sample: 1, sampleAll: true },
    text: {
      font: 'Inter, system-ui, sans-serif',
      size: 48,
      weight: 400,
      italic: false,
      align: 'left',
      antialias: true,
    },
    shape: {
      type: 'rectangle',
      fill: true,
      stroke: false,
      strokeWidth: 4,
      radius: 0,
      sides: 5,
      inset: 0.5,
    },
  };
}

/** Which brush settings a painting tool uses. */
export function brushKey(tool: ToolId): 'brush' | 'pencil' | 'eraser' | 'clone' | null {
  if (tool === 'brush' || tool === 'pencil' || tool === 'eraser' || tool === 'clone') return tool;
  return null;
}

/** The size setting a tool has, for the [ and ] keys. */
export function sizeKey(
  tool: ToolId,
): 'brush' | 'pencil' | 'eraser' | 'clone' | 'heal' | 'retouch' | 'tone' | 'sponge' | null {
  const brush = brushKey(tool);
  if (brush) return brush;
  if (tool === 'spot-heal') return 'heal';
  if (tool === 'blur' || tool === 'sharpen' || tool === 'smudge') return 'retouch';
  if (tool === 'dodge' || tool === 'burn') return 'tone';
  if (tool === 'sponge') return 'sponge';
  return null;
}
