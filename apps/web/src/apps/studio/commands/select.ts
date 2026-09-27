/**
 * The Select menu: all, none, the last selection, the inverse, growing it
 * by colour, the Modify dialogs, and loading layers and masks as
 * selections.
 */
import type { RGB } from '../engine/color';
import { renderDocument, renderLayer } from '../engine/composite';
import {
  borderMask,
  colorRangeMask,
  contractMask,
  expandMask,
  featherMask,
  smoothMask,
  type ColorRangeTarget,
} from '../engine/mask-ops';
import { maskSelection } from '../engine/layer-masks';
import {
  combineMasks,
  invertMask,
  isMaskEmpty,
  rectMask,
  type CombineMode,
  type Mask,
} from '../engine/mask';
import { growSelection, lastSelection, transparencySelection } from '../engine/select-ops';
import type { SelectionModify } from '../state/dialogs';
import { activeLayer, type Studio } from '../state/store';
import { deselect } from '../tools/select';
import { notify, type ToolApi } from '../tools/types';
import type { StudioMenu } from './shortcuts';

function select(api: ToolApi, label: string, selection: Mask | null): void {
  const { doc, commit } = api.store.getState();
  const next = selection && !isMaskEmpty(selection) ? selection : null;
  if (next === null && doc.selection === null) return;
  commit(next ? label : 'Deselect', { ...doc, selection: next });
}

export function selectAll(api: ToolApi): void {
  const { doc } = api.store.getState();
  select(
    api,
    'Select All',
    rectMask(doc.width, doc.height, { x: 0, y: 0, width: doc.width, height: doc.height }),
  );
}

export function reselect(api: ToolApi): void {
  const { history, doc } = api.store.getState();
  const last = lastSelection(history, doc);
  if (last) select(api, 'Reselect', last);
}

export function inverse(api: ToolApi): void {
  const { doc } = api.store.getState();
  if (doc.selection) select(api, 'Inverse', invertMask(doc.selection));
}

/** Grow or Similar, by the Magic Wand's tolerance and sampling. */
export function grow(api: ToolApi, contiguous: boolean): void {
  const state = api.store.getState();
  const { doc, settings } = state;
  const layer = activeLayer(state);
  if (!doc.selection) return;
  const pixels = settings.wand.sampleAll || !layer ? renderDocument(doc) : renderLayer(doc, layer);
  select(
    api,
    contiguous ? 'Grow' : 'Similar',
    growSelection(pixels, doc.selection, settings.wand.tolerance, contiguous),
  );
}

/** Modify › Feather, Expand, Contract, Border or Smooth by `amount` pixels. */
export function modifySelection(api: ToolApi, op: SelectionModify, amount: number): void {
  const { selection } = api.store.getState().doc;
  if (!selection || amount <= 0) return;
  const ops = {
    feather: featherMask,
    expand: expandMask,
    contract: contractMask,
    border: borderMask,
    smooth: smoothMask,
  };
  const label = `${op.charAt(0).toUpperCase()}${op.slice(1)}`;
  select(api, label, ops[op](selection, amount));
}

/** Select › Color Range, combined with the current selection. */
export function selectColorRange(
  api: ToolApi,
  options: {
    target: ColorRangeTarget;
    fuzziness: number;
    color: RGB;
    invert: boolean;
    mode: CombineMode;
  },
): void {
  const { doc } = api.store.getState();
  const range = colorRangeMask(
    renderDocument(doc),
    options.target,
    options.fuzziness,
    options.color,
  );
  const shape = options.invert ? invertMask(range) : range;
  select(api, 'Color Range', combineMasks(doc.selection, shape, options.mode));
}

export function loadTransparency(api: ToolApi): void {
  const state = api.store.getState();
  const layer = activeLayer(state);
  if (!layer) return;
  const selection = transparencySelection(state.doc, layer);
  if (isMaskEmpty(selection)) notify(api, 'The layer has no pixels to select.');
  else select(api, 'Load Selection', selection);
}

export function loadMask(api: ToolApi): void {
  const state = api.store.getState();
  const mask = activeLayer(state)?.mask;
  if (mask) select(api, 'Load Selection', maskSelection(state.doc, mask));
}

const MODIFY: { op: SelectionModify; label: string; keys?: string[] }[] = [
  { op: 'border', label: 'Border…' },
  { op: 'smooth', label: 'Smooth…' },
  { op: 'expand', label: 'Expand…' },
  { op: 'contract', label: 'Contract…' },
  { op: 'feather', label: 'Feather…', keys: ['Shift+F6'] },
];

export function selectMenu(api: ToolApi, state: Studio): StudioMenu {
  const { doc } = state;
  const selected = doc.selection !== null;
  const layer = activeLayer(state);
  return {
    label: 'Select',
    entries: [
      { label: 'All', keys: ['Ctrl+A'], onSelect: () => selectAll(api) },
      { label: 'Deselect', keys: ['Ctrl+D'], disabled: !selected, onSelect: () => deselect(api) },
      {
        label: 'Reselect',
        keys: ['Ctrl+Shift+D'],
        disabled: selected || lastSelection(state.history, doc) === null,
        onSelect: () => reselect(api),
      },
      {
        label: 'Inverse',
        keys: ['Ctrl+Shift+I'],
        disabled: !selected,
        onSelect: () => inverse(api),
      },
      { type: 'separator' },
      { label: 'Color Range…', onSelect: () => state.set({ dialog: { kind: 'color-range' } }) },
      {
        label: 'Modify',
        disabled: !selected,
        submenu: MODIFY.map(({ op, label, keys }) => ({
          label,
          keys,
          disabled: !selected,
          onSelect: () => state.set({ dialog: { kind: 'modify-selection', op } }),
        })),
      },
      { label: 'Grow', disabled: !selected, onSelect: () => grow(api, true) },
      { label: 'Similar', disabled: !selected, onSelect: () => grow(api, false) },
      { type: 'separator' },
      {
        label: 'Load Selection',
        disabled: !layer,
        submenu: [
          { label: 'Layer Transparency', disabled: !layer, onSelect: () => loadTransparency(api) },
          { label: 'Layer Mask', disabled: !layer?.mask, onSelect: () => loadMask(api) },
        ],
      },
    ],
  };
}
