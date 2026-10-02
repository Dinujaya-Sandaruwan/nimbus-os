import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { useLatest } from '@/hooks/useLatest';
import { isAction, type MenuEntry } from '@/shell/menu/types';
import { useAppMenus } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';

import { usePilot } from './pilot';
import { useGamesStore } from './store';

function subscribeVisibility(listener: () => void) {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

/**
 * Whether the game has the player's attention: its window is focused (or
 * a pilot is playing it) and the page is showing. Action games pause when
 * it turns false.
 */
export function useGameActive(): boolean {
  const { focused } = useWindow();
  const piloted = usePilot() !== undefined;
  const visible = useSyncExternalStore(subscribeVisibility, () => !document.hidden);
  return (focused || piloted) && visible;
}

/** Calls `pause` when the player looks away while the game is playing. */
export function useAutoPause(playing: boolean, pause: () => void): void {
  const active = useGameActive();
  const latest = useLatest(pause);
  useEffect(() => {
    if (playing && !active) latest.current();
  }, [playing, active, latest]);
}

/**
 * A value a game model changes as it runs (score, lives, level) that the
 * interface around the canvas shows. Setting the same value is free.
 */
export class Signal<T> {
  private listeners = new Set<() => void>();

  constructor(private current: T) {}

  get value(): T {
    return this.current;
  }

  set(value: T): void {
    if (Object.is(value, this.current)) return;
    this.current = value;
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

export function useSignal<T>(signal: Signal<T>): T {
  return useSyncExternalStore(signal.subscribe, () => signal.value);
}

export interface GameMenuOptions {
  /** The game's app id, for its Sound switch. */
  game: string;
  onNewGame: () => void;
  /** Leave out for games that do not pause (turn-based ones). */
  paused?: boolean;
  onTogglePause?: () => void;
  onShowScores?: () => void;
  /** Game-specific entries, e.g. difficulty, shown after the standard ones. */
  entries?: MenuEntry[];
}

/**
 * The Game menu in the menu bar (New Game, Pause, Sound, High Scores, plus
 * the game's own entries) and its keys: F2 starts a new game, P or Esc
 * pauses and resumes.
 */
export function useGameMenu(options: GameMenuOptions): void {
  const window = useWindow();
  const latest = useLatest(options);
  const muted = useGamesStore((s) => !!s.muted[options.game]);
  const toggleSound = useGamesStore((s) => s.toggleSound);
  const pausable = options.onTogglePause !== undefined;
  const scores = options.onShowScores !== undefined;

  // Rebuilt only when what the menu shows changes, not on every render.
  const extra = options.entries ?? [];
  const signature = JSON.stringify(
    extra.map((entry) =>
      isAction(entry) ? [entry.label, entry.checked, entry.disabled, entry.submenu?.length] : 0,
    ),
  );
  const [entries, setEntries] = useState(extra);
  const [shown, setShown] = useState(signature);
  if (shown !== signature) {
    setShown(signature);
    setEntries(extra);
  }

  const menus = useMemo(
    () => [
      {
        label: 'Game',
        entries: [
          { label: 'New Game', shortcut: 'F2', onSelect: () => latest.current.onNewGame() },
          ...(pausable
            ? [
                {
                  label: options.paused ? 'Resume' : 'Pause',
                  shortcut: 'P',
                  onSelect: () => latest.current.onTogglePause?.(),
                },
              ]
            : []),
          { type: 'separator' as const },
          {
            label: 'Sound',
            checked: !muted,
            onSelect: () => toggleSound(latest.current.game),
          },
          ...(scores
            ? [{ label: 'High Scores…', onSelect: () => latest.current.onShowScores?.() }]
            : []),
          ...(entries.length ? [{ type: 'separator' as const }, ...entries] : []),
        ],
      },
    ],
    [pausable, scores, options.paused, muted, toggleSound, entries, latest],
  );
  useAppMenus(window.id, menus);

  useEffect(() => {
    if (!window.focused) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      if ((event.target as HTMLElement | null)?.closest('input, textarea')) return;
      if (event.code === 'F2') {
        event.preventDefault();
        latest.current.onNewGame();
      } else if (event.code === 'KeyP' || event.code === 'Escape') {
        if (!latest.current.onTogglePause) return;
        event.preventDefault();
        latest.current.onTogglePause();
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  }, [window.focused, latest]);
}
