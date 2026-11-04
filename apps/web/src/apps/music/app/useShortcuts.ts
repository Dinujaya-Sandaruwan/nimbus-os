/** Music's keys, while its window has focus. Arrow keys up and down belong to the song rows. */
import type { KeyboardEvent, MouseEvent, RefObject } from 'react';

import { cycleRepeat, next, previous, skip, togglePlay } from '@/stores/player';

import { goTo, setNowPlaying, useNavStore } from '../shared/nav';
import { changeVolume, toggleMute, toggleSourceShuffle } from '../shared/playback';

import { SECTIONS } from './sections';

const SEEK_SECONDS = 5;
const VOLUME_STEP = 0.1;

/**
 * A button clicked with the mouse hands the keyboard back, so Space goes on playing and pausing
 * rather than clicking it again. One pressed from the keyboard (`detail` is 0) keeps the focus.
 */
export function returnKeysAfterClick(event: MouseEvent<HTMLElement>): void {
  const target = event.target as HTMLElement;
  if (event.detail > 0 && target.closest('button, a')) {
    event.currentTarget.focus({ preventScroll: true });
  }
}

export function useShortcuts(root: RefObject<HTMLElement | null>) {
  return (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select')) return;
    const { code, altKey, metaKey, ctrlKey } = event;
    if (metaKey || ctrlKey) return;

    if (code === 'Escape') {
      if (!useNavStore.getState().nowPlaying) return;
      setNowPlaying(false);
    } else if (altKey) {
      if (code === 'ArrowRight') next();
      else if (code === 'ArrowLeft') previous();
      else if (code === 'ArrowUp') changeVolume(VOLUME_STEP);
      else if (code === 'ArrowDown') changeVolume(-VOLUME_STEP);
      else if (/^Digit[1-9]$/.test(code)) {
        const section = SECTIONS[Number(code.slice(5)) - 1];
        if (!section) return;
        goTo({ kind: section.kind });
      } else return;
    } else if (code === 'Space') {
      if (target.closest('button, a')) return;
      togglePlay();
    } else if (code === 'ArrowRight') skip(SEEK_SECONDS);
    else if (code === 'ArrowLeft') skip(-SEEK_SECONDS);
    else if (code === 'KeyS') toggleSourceShuffle();
    else if (code === 'KeyR') cycleRepeat();
    else if (code === 'KeyM') toggleMute();
    else if (code === 'Slash') {
      setNowPlaying(false);
      root.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    } else return;
    event.preventDefault();
  };
}
