/**
 * The Image menu: adjustments applied to the layer, the automatic
 * corrections, and changes to the whole canvas (size, rotation, trim).
 */
import {
  ADJUSTMENT_NAMES,
  applyAdjustment,
  defaultAdjustment,
  type Adjustment,
  type AdjustmentKind,
} from '../engine/adjustments';
import { autoColor, autoContrast, autoTone, equalize, histogram } from '../engine/histogram';
import {
  cropImage,
  flipImage,
  revealAll,
  rotateImage,
  trimBounds,
  trimImage,
  type TrimBasis,
} from '../engine/image-ops';
import { maskBounds } from '../engine/mask';
import { clonePixels, type Pixels } from '../engine/pixels';
import type { Studio } from '../state/store';
import { notify, type ToolApi } from '../tools/types';
import { applyToTarget } from './pixels';
import type { StudioEntry, StudioMenu } from './shortcuts';

/** Applies an adjustment to the layer (or mask), inside the selection. */
export function adjustTarget(api: ToolApi, adjustment: Adjustment, label?: string): void {
  applyToTarget(api, label ?? ADJUSTMENT_NAMES[adjustment.kind], (p) =>
    applyAdjustment(clonePixels(p), adjustment),
  );
}

type AutoKind = 'tone' | 'contrast' | 'color';
const AUTO = { tone: autoTone, contrast: autoContrast, color: autoColor };
const AUTO_LABELS = { tone: 'Auto Tone', contrast: 'Auto Contrast', color: 'Auto Color' };

/** Auto Tone, Contrast or Color, measured on the layer itself. */
export function autoCorrect(api: ToolApi, kind: AutoKind): void {
  applyToTarget(api, AUTO_LABELS[kind], (p: Pixels) =>
    applyAdjustment(clonePixels(p), AUTO[kind](histogram(p, p.width * p.height > 4e6 ? 4 : 1))),
  );
}

/** Changes the whole document as one step. */
function change(api: ToolApi, label: string, next: (doc: Studio['doc']) => Studio['doc']): void {
  const state = api.store.getState();
  state.commit(label, next(state.doc));
}

export function rotateCanvas(api: ToolApi, turns: 1 | 2 | 3): void {
  const labels = { 1: 'Rotate 90° Clockwise', 2: 'Rotate 180°', 3: 'Rotate 90° Counter Clockwise' };
  change(api, labels[turns], (doc) => rotateImage(doc, turns));
}

export function flipCanvas(api: ToolApi, horizontal: boolean): void {
  const label = horizontal ? 'Flip Canvas Horizontal' : 'Flip Canvas Vertical';
  change(api, label, (doc) => flipImage(doc, horizontal));
}

export function trimCanvas(api: ToolApi, basis: TrimBasis): void {
  const { doc } = api.store.getState();
  const bounds = trimBounds(doc, basis);
  if (!bounds) {
    notify(api, 'There’s nothing to trim.');
    return;
  }
  if (bounds.width === doc.width && bounds.height === doc.height) {
    notify(api, 'There’s nothing to trim.');
    return;
  }
  change(api, 'Trim', (d) => trimImage(d, basis));
}

/** Image › Crop: to the selection's bounds. */
export function cropToSelection(api: ToolApi): void {
  const { doc, settings } = api.store.getState();
  const bounds = doc.selection ? maskBounds(doc.selection) : null;
  if (!bounds) return;
  change(api, 'Crop', (d) => ({
    ...cropImage(d, bounds, settings.crop.deletePixels),
    selection: null,
  }));
}

/** Adjustments with a dialog, and their shortcuts, in Photoshop's order. */
const ADJUSTMENT_MENU: (AdjustmentKind | null)[] = [
  'brightness-contrast',
  'levels',
  'curves',
  'exposure',
  null,
  'vibrance',
  'hue-saturation',
  'color-balance',
  'black-white',
  'photo-filter',
  'channel-mixer',
  null,
  'invert',
  'posterize',
  'threshold',
  'gradient-map',
  'selective-color',
  null,
  'desaturate',
];

const ADJUSTMENT_KEYS: Partial<Record<AdjustmentKind, string[]>> = {
  levels: ['Ctrl+L'],
  curves: ['Ctrl+M'],
  'hue-saturation': ['Ctrl+U'],
  'color-balance': ['Ctrl+B'],
  'black-white': ['Ctrl+Alt+Shift+B'],
  invert: ['Ctrl+I'],
  desaturate: ['Ctrl+Shift+U'],
};

/** Adjustments with nothing to set run at once. */
const IMMEDIATE = new Set<AdjustmentKind>(['invert', 'desaturate']);

export function adjustmentEntries(
  api: ToolApi,
  onPick: (kind: AdjustmentKind) => void,
): StudioEntry[] {
  const entries: StudioEntry[] = ADJUSTMENT_MENU.map((kind) =>
    kind === null
      ? { type: 'separator' as const }
      : {
          label: IMMEDIATE.has(kind) ? ADJUSTMENT_NAMES[kind] : `${ADJUSTMENT_NAMES[kind]}…`,
          keys: ADJUSTMENT_KEYS[kind],
          onSelect: () => onPick(kind),
        },
  );
  entries.push({
    label: 'Equalize',
    onSelect: () => applyToTarget(api, 'Equalize', (p) => equalize(clonePixels(p))),
  });
  return entries;
}

export function imageMenu(api: ToolApi, state: Studio): StudioMenu {
  const dialog = (d: NonNullable<Studio['dialog']>) => () => state.set({ dialog: d });
  const pickAdjustment = (kind: AdjustmentKind) => {
    if (IMMEDIATE.has(kind)) adjustTarget(api, defaultAdjustment(kind));
    else state.set({ dialog: { kind: 'adjustment', adjustment: kind } });
  };
  return {
    label: 'Image',
    entries: [
      { label: 'Adjustments', submenu: adjustmentEntries(api, pickAdjustment) },
      { type: 'separator' },
      { label: 'Auto Tone', keys: ['Ctrl+Shift+L'], onSelect: () => autoCorrect(api, 'tone') },
      {
        label: 'Auto Contrast',
        keys: ['Ctrl+Alt+Shift+L'],
        onSelect: () => autoCorrect(api, 'contrast'),
      },
      { label: 'Auto Color', keys: ['Ctrl+Shift+B'], onSelect: () => autoCorrect(api, 'color') },
      { type: 'separator' },
      { label: 'Image Size…', keys: ['Ctrl+Alt+I'], onSelect: dialog({ kind: 'image-size' }) },
      { label: 'Canvas Size…', keys: ['Ctrl+Alt+C'], onSelect: dialog({ kind: 'canvas-size' }) },
      {
        label: 'Image Rotation',
        submenu: [
          { label: '180°', onSelect: () => rotateCanvas(api, 2) },
          { label: '90° Clockwise', onSelect: () => rotateCanvas(api, 1) },
          { label: '90° Counter Clockwise', onSelect: () => rotateCanvas(api, 3) },
          { label: 'Arbitrary…', onSelect: dialog({ kind: 'rotate' }) },
          { type: 'separator' },
          { label: 'Flip Canvas Horizontal', onSelect: () => flipCanvas(api, true) },
          { label: 'Flip Canvas Vertical', onSelect: () => flipCanvas(api, false) },
        ],
      },
      { label: 'Crop', disabled: !state.doc.selection, onSelect: () => cropToSelection(api) },
      {
        label: 'Trim',
        submenu: [
          { label: 'Transparent Pixels', onSelect: () => trimCanvas(api, 'transparent') },
          { label: 'Top Left Pixel Color', onSelect: () => trimCanvas(api, 'top-left') },
          { label: 'Bottom Right Pixel Color', onSelect: () => trimCanvas(api, 'bottom-right') },
        ],
      },
      {
        label: 'Reveal All',
        onSelect: () => change(api, 'Reveal All', revealAll),
      },
    ],
  };
}
