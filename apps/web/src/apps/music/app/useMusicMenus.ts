/** Music's entries in the menu bar. */
import { useMemo } from 'react';

import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import {
  cycleRepeat,
  currentTrack,
  next,
  previous,
  setRepeat,
  togglePlay,
  usePlayerStore,
} from '@/stores/player';
import { launchApp } from '@/system/launch';

import { chooseFiles, createSamples, useImportStore } from '../features/library/importing';
import { goTo, sectionOf, setNowPlaying, useNavStore } from '../shared/nav';
import { changeVolume, toggleMute, toggleSourceShuffle } from '../shared/playback';

import { SECTIONS } from './sections';

export function useMusicMenus(windowId: string, folder: string): void {
  const view = useNavStore((s) => s.view);
  const nowPlaying = useNavStore((s) => s.nowPlaying);
  const samples = useImportStore((s) => s.samples);
  const status = usePlayerStore((s) => s.status);
  const hasTrack = usePlayerStore((s) => currentTrack(s) !== null);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const section = sectionOf(view);

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [
          { label: 'Add Music…', onSelect: () => chooseFiles(folder) },
          {
            label: samples ? 'Creating Sample Songs…' : 'Create Sample Songs',
            disabled: samples !== null,
            onSelect: () => createSamples(folder),
          },
          {
            label: 'Show Music Folder in Files',
            onSelect: () => launchApp('files', { path: folder }),
          },
        ],
      },
      {
        label: 'View',
        entries: [
          ...SECTIONS.map((item, i) => ({
            label: item.label,
            shortcut: `⌥${i + 1}`,
            checked: section === item.kind,
            onSelect: () => goTo({ kind: item.kind }),
          })),
          { type: 'separator' as const },
          {
            label: 'Now Playing',
            checked: nowPlaying,
            disabled: !hasTrack,
            onSelect: () => setNowPlaying(!nowPlaying),
          },
        ],
      },
      {
        label: 'Controls',
        entries: [
          {
            label: status === 'playing' ? 'Pause' : 'Play',
            shortcut: 'Space',
            disabled: !hasTrack,
            onSelect: togglePlay,
          },
          { label: 'Next', shortcut: '⌥→', disabled: !hasTrack, onSelect: next },
          { label: 'Previous', shortcut: '⌥←', disabled: !hasTrack, onSelect: previous },
          { type: 'separator' },
          { label: 'Shuffle', shortcut: 'S', checked: shuffle, onSelect: toggleSourceShuffle },
          {
            label: 'Repeat',
            submenu: (['off', 'all', 'one'] as const).map((mode) => ({
              label: mode === 'off' ? 'Off' : mode === 'all' ? 'All' : 'One',
              checked: repeat === mode,
              onSelect: () => setRepeat(mode),
            })),
          },
          { label: 'Next Repeat Mode', shortcut: 'R', onSelect: cycleRepeat },
          { type: 'separator' },
          { label: 'Increase Volume', shortcut: '⌥↑', onSelect: () => changeVolume(0.1) },
          { label: 'Decrease Volume', shortcut: '⌥↓', onSelect: () => changeVolume(-0.1) },
          { label: 'Mute', shortcut: 'M', onSelect: toggleMute },
        ],
      },
    ],
    [folder, samples, section, nowPlaying, status, hasTrack, shuffle, repeat],
  );
  useAppMenus(windowId, menus);
}
