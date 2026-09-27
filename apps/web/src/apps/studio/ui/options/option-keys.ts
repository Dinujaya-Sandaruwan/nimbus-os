/**
 * Which settings the options bar shows for each tool, and the choices it
 * offers that aren't kept elsewhere.
 */
import { BLEND_MODE_GROUPS, type BlendMode } from '../../engine/blend';
import type { ShapeType } from '../../engine/document';
import type { ToneRange } from '../../engine/paint';
import { defaultSettings, type Settings, type ToolId } from '../../state/tools';

const SETTINGS_KEYS: Record<ToolId, keyof Settings | null> = {
  move: 'move',
  'marquee-rect': 'selection',
  'marquee-ellipse': 'selection',
  lasso: 'selection',
  'polygon-lasso': 'selection',
  'magic-wand': 'wand',
  crop: 'crop',
  eyedropper: 'eyedropper',
  'spot-heal': 'heal',
  clone: 'clone',
  brush: 'brush',
  pencil: 'pencil',
  eraser: 'eraser',
  bucket: 'bucket',
  gradient: 'gradient',
  blur: 'retouch',
  sharpen: 'retouch',
  smudge: 'retouch',
  dodge: 'tone',
  burn: 'tone',
  sponge: 'sponge',
  text: 'text',
  shape: 'shape',
  hand: null,
  zoom: null,
};

/** The settings a tool uses, or null for tools without any. */
export const settingsKeyOf = (tool: ToolId): keyof Settings | null => SETTINGS_KEYS[tool];

/** Puts a tool's settings back as they started. */
export function resetToolSettings(
  tool: ToolId,
  setSettings: <K extends keyof Settings>(key: K, patch: Partial<Settings[K]>) => void,
): void {
  const key = settingsKeyOf(tool);
  if (key) setSettings(key, defaultSettings()[key]);
}

export const BLEND_MODE_OPTIONS: { value: BlendMode; label: string }[] =
  BLEND_MODE_GROUPS.flat().map(({ mode, label }) => ({ value: mode, label }));

export const TONE_RANGES: { value: ToneRange; label: string }[] = [
  { value: 'shadows', label: 'Shadows' },
  { value: 'midtones', label: 'Midtones' },
  { value: 'highlights', label: 'Highlights' },
];

export const SHAPE_TYPES: { value: ShapeType; label: string }[] = [
  { value: 'rectangle', label: 'Rectangle' },
  { value: 'ellipse', label: 'Ellipse' },
  { value: 'polygon', label: 'Polygon' },
  { value: 'star', label: 'Star' },
  { value: 'line', label: 'Line' },
];

export const SAMPLE_SIZES: { value: string; label: string }[] = [
  { value: '1', label: 'Point Sample' },
  { value: '3', label: '3 by 3 Average' },
  { value: '5', label: '5 by 5 Average' },
  { value: '11', label: '11 by 11 Average' },
];

/** Crop ratios as width ÷ height; the empty value crops freely. */
export const CROP_RATIOS: { value: string; label: string; ratio: number | null }[] = [
  { value: '', label: 'Ratio', ratio: null },
  { value: '1:1', label: '1 : 1 (Square)', ratio: 1 },
  { value: '4:5', label: '4 : 5 (8 : 10)', ratio: 4 / 5 },
  { value: '5:7', label: '5 : 7', ratio: 5 / 7 },
  { value: '2:3', label: '2 : 3 (4 : 6)', ratio: 2 / 3 },
  { value: '3:2', label: '3 : 2', ratio: 3 / 2 },
  { value: '4:3', label: '4 : 3', ratio: 4 / 3 },
  { value: '16:9', label: '16 : 9', ratio: 16 / 9 },
  { value: '9:16', label: '9 : 16', ratio: 9 / 16 },
];

/** The listed ratio nearest `ratio`, so a stored value finds its entry. */
export function cropRatioValue(ratio: number | null): string {
  if (ratio === null) return '';
  const match = CROP_RATIOS.find((r) => r.ratio !== null && Math.abs(r.ratio - ratio) < 1e-6);
  return match?.value ?? '';
}
