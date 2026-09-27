/**
 * The menu bar while a Studio window is focused. Each menu lives in its
 * own module; this puts them together.
 */
import { canRedo, canUndo } from '../engine/history';
import { activeLayer, type Studio } from '../state/store';
import type { ToolApi } from '../tools/types';
import { openFile, revertFile, saveFile, saveFileAs } from './file';
import { filterMenu } from './filter';
import { imageMenu } from './image';
import { layerMenu } from './layer';
import { selectMenu } from './select';
import type { StudioMenu } from './shortcuts';
import { actualPixels, fitOnScreen, zoomStep } from './view';

/**
 * What the menus depend on. Menus are rebuilt only when this changes, not
 * on every pointer move.
 */
export function menuKey(state: Studio): string {
  const layer = activeLayer(state);
  return [
    state.history.index,
    state.history.entries.length,
    state.doc.selection ? 1 : 0,
    layer?.id,
    layer?.kind,
    layer?.visible,
    layer?.clipped,
    layer?.mask ? `${layer.mask.enabled}${layer.mask.linked}` : 0,
    layer ? Object.keys(layer.effects).length : 0,
    state.doc.layers.length,
    state.path,
    state.showGuides,
    state.showSelection,
    state.editMask,
    state.interaction?.kind,
    state.lastFilter?.id,
  ].join('|');
}

function fileMenu(api: ToolApi, state: Studio): StudioMenu {
  return {
    label: 'File',
    replace: true,
    entries: [
      { label: 'Open…', keys: ['Alt+O', 'Ctrl+O'], onSelect: () => void openFile(api) },
      { type: 'separator' },
      { label: 'Save', keys: ['Alt+S', 'Ctrl+S'], onSelect: () => void saveFile(api) },
      {
        label: 'Save As…',
        keys: ['Alt+Shift+S', 'Ctrl+Shift+S'],
        onSelect: () => void saveFileAs(api),
      },
      {
        label: 'Revert',
        disabled: !state.path,
        onSelect: () => void revertFile(api),
      },
    ],
  };
}

function editMenu(state: Studio): StudioMenu {
  const { history } = state;
  const undoLabel = history.entries[history.index]?.label;
  const redoLabel = history.entries[history.index + 1]?.label;
  return {
    label: 'Edit',
    replace: true,
    entries: [
      {
        label: canUndo(history) ? `Undo ${undoLabel ?? ''}`.trim() : 'Undo',
        keys: ['Ctrl+Z'],
        disabled: !canUndo(history),
        onSelect: () => state.undo(),
      },
      {
        label: canRedo(history) ? `Redo ${redoLabel ?? ''}`.trim() : 'Redo',
        keys: ['Ctrl+Shift+Z', 'Ctrl+Y'],
        disabled: !canRedo(history),
        onSelect: () => state.redo(),
      },
    ],
  };
}

function viewMenu(api: ToolApi, state: Studio): StudioMenu {
  return {
    label: 'View',
    replace: true,
    entries: [
      { label: 'Zoom In', keys: ['Ctrl+='], onSelect: () => zoomStep(api, 1) },
      { label: 'Zoom Out', keys: ['Ctrl+Minus'], onSelect: () => zoomStep(api, -1) },
      { label: 'Fit on Screen', keys: ['Ctrl+0'], onSelect: () => fitOnScreen(api) },
      { label: '100%', keys: ['Ctrl+1'], onSelect: () => actualPixels(api) },
      { type: 'separator' },
      {
        label: 'Show Selection Edges',
        keys: ['Ctrl+H'],
        checked: state.showSelection,
        onSelect: () => state.set({ showSelection: !state.showSelection }),
      },
      {
        label: 'Show Guides',
        keys: ['Ctrl+;'],
        checked: state.showGuides,
        onSelect: () => state.set({ showGuides: !state.showGuides }),
      },
    ],
  };
}

export function buildMenus(api: ToolApi): StudioMenu[] {
  const state = api.store.getState();
  return [fileMenu(api, state), editMenu(state), imageMenu(api, state), layerMenu(api, state),
    selectMenu(api, state),
    filterMenu(api, state), viewMenu(api, state)];
}
