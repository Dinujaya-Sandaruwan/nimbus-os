/** A monitor's view settings, changed from its buttons, wrench menu and View menu. */
import type { MenuEntry } from '@/shell/menu/types';

import type { MonitorId, MonitorSettings, MontageStore } from '../../shared/store/store';
import { RESOLUTIONS, ZOOMS, zoomLabel } from './geometry';

export function updateMonitor(
  store: MontageStore,
  monitor: MonitorId,
  patch: Partial<MonitorSettings>,
): void {
  const { monitors, set } = store.getState();
  set({ monitors: { ...monitors, [monitor]: { ...monitors[monitor], ...patch } } });
}

/** The wrench menu's choices, also under View in the menu bar. */
export function monitorSettingsEntries(store: MontageStore, monitor: MonitorId): MenuEntry[] {
  const settings = store.getState().monitors[monitor];
  const resolutions = (key: 'resolution' | 'pausedResolution'): MenuEntry[] =>
    RESOLUTIONS.map(({ label, value }) => ({
      label,
      checked: settings[key] === value,
      onSelect: () => {
        updateMonitor(store, monitor, { [key]: value });
      },
    }));
  return [
    { label: 'Playback Resolution', submenu: resolutions('resolution') },
    { label: 'Paused Resolution', submenu: resolutions('pausedResolution') },
    { type: 'separator' },
    {
      label: 'Loop',
      checked: settings.loop,
      onSelect: () => {
        updateMonitor(store, monitor, { loop: !settings.loop });
      },
    },
    {
      label: 'Safe Margins',
      checked: settings.safeMargins,
      onSelect: () => {
        updateMonitor(store, monitor, { safeMargins: !settings.safeMargins });
      },
    },
    ...(monitor === 'program'
      ? [
          {
            label: 'Multi-Camera',
            checked: settings.multiCamera,
            onSelect: () => {
              updateMonitor(store, monitor, { multiCamera: !settings.multiCamera });
            },
          },
        ]
      : []),
  ];
}

export function zoomEntries(store: MontageStore, monitor: MonitorId): MenuEntry[] {
  const { zoom } = store.getState().monitors[monitor];
  return (['fit', ...ZOOMS] as const).map((value) => ({
    label: zoomLabel(value),
    checked: zoom === value,
    onSelect: () => {
      updateMonitor(store, monitor, { zoom: value });
    },
  }));
}
