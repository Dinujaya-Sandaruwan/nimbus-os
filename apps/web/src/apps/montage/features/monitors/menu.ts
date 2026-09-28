/**
 * The View menu: playing and shuttling, and how the monitor with the focus
 * shows its picture. It acts on the Source monitor while that has the
 * focus, and on the Program monitor from anywhere else.
 */
import type { MontageMenu } from '../../shared/commands/shortcuts';
import { deckFor, playerFor } from '../../shared/playback/player';
import type { MontageStore } from '../../shared/store/store';
import * as act from './actions';
import { isFullScreen, toggleFullScreen } from './fullscreen';
import { monitorSettingsEntries, zoomEntries } from './settings';

export function viewMenu(store: MontageStore): MontageMenu {
  const state = store.getState();
  const monitor = act.currentMonitor(state);
  const off = deckFor(state, monitor) === null;
  const player = playerFor(store);
  const playing = state.playback?.monitor === monitor;
  return {
    label: 'View',
    entries: [
      { type: 'header', label: monitor === 'source' ? 'Source Monitor' : 'Program Monitor' },
      {
        label: playing ? 'Stop' : 'Play',
        keys: ['Space'],
        disabled: off,
        onSelect: () => {
          player.toggle(monitor);
        },
      },
      {
        label: 'Play In to Out',
        keys: ['Ctrl+Shift+Space'],
        disabled: off,
        onSelect: () => {
          act.playInToOut(store, monitor);
        },
      },
      {
        label: 'Play Around',
        keys: ['Shift+K'],
        disabled: off,
        onSelect: () => {
          act.playAround(store, monitor);
        },
      },
      {
        label: 'Shuttle Left',
        keys: ['J'],
        disabled: off,
        onSelect: () => {
          player.shuttle(monitor, -1);
        },
      },
      {
        label: 'Shuttle Stop',
        keys: ['K'],
        disabled: off,
        onSelect: () => {
          player.stop();
        },
      },
      {
        label: 'Shuttle Right',
        keys: ['L'],
        disabled: off,
        onSelect: () => {
          player.shuttle(monitor, 1);
        },
      },
      { type: 'separator' },
      ...monitorSettingsEntries(store, monitor),
      { type: 'separator' },
      { label: 'Magnification', submenu: zoomEntries(store, monitor) },
      {
        label: 'Full Screen',
        keys: ['Ctrl+`'],
        checked: isFullScreen(store, monitor),
        disabled: off,
        onSelect: () => {
          toggleFullScreen(store, monitor);
        },
      },
    ],
  };
}
