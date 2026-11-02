/**
 * The menu bar while a Studio window is focused. Each menu lives in its
 * own module; this puts them together.
 */
import { activeLayer, type Studio } from '../state/store';
import { clearGuides } from '../tools/guides';
import type { ToolApi } from '../tools/types';
import { heavyMenu } from './busy';
import { exportPsd, openFile, revertFile, saveFile, saveFileAs } from './file';
import { editMenu } from './edit';
import { filterMenu } from './filter';
import { imageMenu } from './image';
import { layerMenu } from './layer';
import { placeImage } from './place';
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
    state.showRulers,
    state.doc.guides.length,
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
      {
        label: 'New…',
        keys: ['Alt+N', 'Ctrl+N'],
        onSelect: () => state.set({ dialog: { kind: 'new-document' } }),
      },
      { label: 'Open…', keys: ['Alt+O', 'Ctrl+O'], onSelect: () => void openFile(api) },
      { label: 'Place Image…', onSelect: () => void placeImage(api) },
      { type: 'separator' },
      { label: 'Save', keys: ['Alt+S', 'Ctrl+S'], onSelect: () => void saveFile(api) },
      {
        label: 'Save As…',
        keys: ['Alt+Shift+S', 'Ctrl+Shift+S'],
        onSelect: () => void saveFileAs(api),
      },
      {
        label: 'Export As…',
        keys: ['Ctrl+Alt+Shift+W'],
        onSelect: () => state.set({ dialog: { kind: 'export' } }),
      },
      { label: 'Export Photoshop Copy…', onSelect: () => void exportPsd(api) },
      {
        label: 'Revert',
        disabled: !state.path,
        onSelect: () => void revertFile(api),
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
      {
        label: 'Clear Guides',
        disabled: state.doc.guides.length === 0,
        onSelect: () => clearGuides(api.store),
      },
      {
        label: 'Show Rulers',
        keys: ['Ctrl+R'],
        checked: state.showRulers,
        onSelect: () => state.set({ showRulers: !state.showRulers }),
      },
    ],
  };
}

export function buildMenus(api: ToolApi): StudioMenu[] {
  const state = api.store.getState();
  return [
    fileMenu(api, state),
    editMenu(api, state),
    heavyMenu(api.store, imageMenu(api, state)),
    heavyMenu(api.store, layerMenu(api, state)),
    heavyMenu(api.store, selectMenu(api, state)),
    heavyMenu(api.store, filterMenu(api, state)),
    viewMenu(api, state),
  ];
}
