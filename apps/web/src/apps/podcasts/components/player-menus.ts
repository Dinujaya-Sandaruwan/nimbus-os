/** The speed and sleep timer choices, for the player and the menu bar. */
import type { MenuEntry } from '@/shell/menu/types';
import { usePlayerStore } from '@/stores/player';

import { setSleepTimer, setSpeed, usePlayback } from '../library/playback';
import { useLibrary } from '../library/store';

export const SPEEDS = [0.5, 0.8, 1, 1.1, 1.2, 1.5, 1.8, 2, 2.5, 3];
export const SLEEP_MINUTES = [5, 10, 15, 30, 45, 60];

export const speedLabel = (rate: number) => `${Number(rate.toFixed(2))}×`;

export function speedMenu(): MenuEntry[] {
  const rate = usePlayback.getState().current
    ? usePlayerStore.getState().rate
    : useLibrary.getState().settings.rate;
  return SPEEDS.map((speed) => ({
    label: speed === 1 ? '1× (Normal)' : speedLabel(speed),
    checked: Math.abs(rate - speed) < 0.01,
    onSelect: () => setSpeed(speed),
  }));
}

export function sleepMenu(): MenuEntry[] {
  const sleep = usePlayback.getState().sleep;
  return [
    { label: 'Off', checked: sleep === null, onSelect: () => setSleepTimer(null) },
    ...SLEEP_MINUTES.map((minutes) => ({
      label: `${minutes} minutes`,
      onSelect: () => setSleepTimer(minutes),
    })),
    {
      label: 'End of Episode',
      checked: sleep?.kind === 'episode',
      onSelect: () => setSleepTimer('episode'),
    },
  ];
}
