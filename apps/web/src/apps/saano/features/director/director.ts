/**
 * Runs Saano's visits. He arrives and asks what to play; the picked game
 * opens in its own window beside him and a bot plays it through its keys
 * and clicks while he comments on how it goes. When the game ends he
 * reacts and asks for another, until he is sent home.
 */
import {
  Signal,
  botPilot,
  pilotWindow,
  type BotContext,
  type CanvasGame,
} from '@/apps/games/engine';
import { getApp } from '@/apps/registry';
import type { Pose } from '@/apps/saano/shared/poses';
import { useSaano, type Phase } from '@/apps/saano/shared/store';
import { getWorkArea } from '@/stores/layout';
import { useWindowsStore, type WindowEntry } from '@/stores/windows';
import { launchApp } from '@/system/launch';

import { BOTS } from './bots';
import { GAME_STARTS, LINES, LineBag, fill, type LineKind } from './lines';
import { gameBounds } from './placement';
import { hush, speak } from './voice';

/** The app whose window is the game picker. */
export const SAANO_APP = 'saano';

/** Waits between the beats of a visit, in ms. */
const PICK_AFTER_HELLO = 2600;
const AGAIN_AFTER_END = 5200;
const AGAIN_AFTER_CLOSE = 3400;
const AWAY_AFTER_BYE = 1900;
/** A finished game is handed back to the player after his reaction starts. */
const RELEASE_AFTER_END = 1500;
/** Clicking him again this soon is ignored, so a line can be read. */
const POKE_MS = 1200;
/** Passing remarks about the score need a bit of quiet first. */
const BRAG_CHANCE = 0.3;
/** Seconds between bits of small talk while playing. */
const CHATTER_MIN = 24;
const CHATTER_MAX = 45;

/** What each thing a bot can report sounds and looks like. */
const BOT_EVENTS: Record<string, [LineKind, Pose]> = {
  slip: ['slip', 'oops'],
  'close-call': ['closeCall', 'shock'],
  'big-play': ['bigPlay', 'happy'],
  thinking: ['thinking', 'think'],
  guess: ['guess', 'think'],
};

const bag = new LineBag();
const timers = new Set<ReturnType<typeof setTimeout>>();
/** Undoes everything tied to the game being played: pilot, watchers, small talk. */
let leaveGame: (() => void) | null = null;
let unwatchWindows: (() => void) | null = null;

/** The games Saano can play. */
export const PLAYABLE = Object.keys(BOTS);

function line(kind: LineKind, details?: Record<string, string | number>): string {
  return fill(bag.pick(kind, LINES[kind]), details);
}

function later(ms: number, run: () => void): void {
  const timer = setTimeout(() => {
    timers.delete(timer);
    run();
  }, ms);
  timers.add(timer);
}

function cancelBeats(): void {
  for (const timer of timers) clearTimeout(timer);
  timers.clear();
}

function setPhase(phase: Phase): void {
  useSaano.setState({ phase });
}

/** Brings Saano to the desktop, or back to picking a game if he is already here. */
export function summon(): void {
  const { phase } = useSaano.getState();
  if (phase === 'away' || phase === 'leaving') {
    cancelBeats();
    useSaano.setState({ phase: 'hello', gameId: null, windowId: null });
    speak(line('hello'), 'wave');
    later(PICK_AFTER_HELLO, askToPick);
    watchWindows();
  } else if (phase === 'over') {
    cancelBeats();
    askToPick();
  }
}

function askToPick(): void {
  setPhase('picking');
  speak(line(useSaano.getState().gameId ? 'again' : 'pick'), 'talk');
}

/**
 * Opens a game beside Saano for him to play, closing the one before it.
 * Resolves once its window is open, or false if it couldn't be.
 */
export async function play(gameId: string): Promise<boolean> {
  const load = BOTS[gameId];
  const app = getApp(gameId);
  if (!load || !app) return false;
  cancelBeats();
  setPhase('loading');

  let factory;
  try {
    factory = await load();
  } catch {
    speak(line('broken'), 'oops');
    setPhase('picking');
    return false;
  }
  // Sent home while the bot loaded.
  if (useSaano.getState().phase !== 'loading') return false;

  closeGame();
  const windows = useWindowsStore.getState();
  const windowId = windows.open(gameId, undefined, {
    bounds: gameBounds(getWorkArea(), app.window),
  });
  if (!windowId) {
    speak(line('broken'), 'oops');
    setPhase('picking');
    return false;
  }

  const context: BotContext = {
    say: (event, details) => {
      const reaction = BOT_EVENTS[event];
      if (reaction && useSaano.getState().phase === 'playing') {
        speak(line(reaction[0], details), reaction[1], true);
      }
    },
    resign: () => finish('resign'),
  };
  let unwatchGame: (() => void) | undefined;
  const release = pilotWindow(
    windowId,
    botPilot(factory, context, (game) => {
      unwatchGame?.();
      unwatchGame = watchGame(game);
    }),
  );
  const chatter = smallTalk();
  leaveGame = () => {
    unwatchGame?.();
    chatter();
    release();
  };

  useSaano.setState({ phase: 'playing', gameId, windowId, pose: 'play' });
  const starts = GAME_STARTS[gameId];
  speak(
    starts && Math.random() < 0.6
      ? bag.pick(`start:${gameId}`, starts)
      : line('start', { game: app.name }),
    'happy',
  );
  closePicker();
  return true;
}

/** Gives the game back to the player and stops watching it. */
function stopPlaying(): void {
  leaveGame?.();
  leaveGame = null;
}

/** Closes the game Saano last played, if its window is still open. */
function closeGame(): void {
  stopPlaying();
  const { windowId } = useSaano.getState();
  if (windowId && useWindowsStore.getState().windows[windowId]) {
    useWindowsStore.getState().close(windowId);
  }
  useSaano.setState({ windowId: null });
}

function closePicker(): void {
  const windows = useWindowsStore.getState();
  for (const entry of Object.values(windows.windows)) {
    if (entry.appId === SAANO_APP) windows.close(entry.id);
  }
}

/** Remarks on the score, lives and levels of the game being played. */
function watchGame(game: CanvasGame): () => void {
  const signals = game as unknown as Record<string, unknown>;
  const signal = (name: string) => {
    const value = signals[name];
    return value instanceof Signal ? (value as Signal<unknown>) : undefined;
  };
  const stops: (() => void)[] = [];
  const numeric = (name: string, onChange: (now: number, before: number) => void) => {
    const watched = signal(name);
    if (!watched) return;
    let before = Number(watched.value);
    stops.push(
      watched.subscribe(() => {
        const now = Number(watched.value);
        if (now !== before) onChange(now, before);
        before = now;
      }),
    );
  };
  const playing = () => useSaano.getState().phase === 'playing';

  const status = signal('status');
  if (status) {
    stops.push(
      status.subscribe(() => {
        if (status.value === 'won') finish('won');
        else if (status.value === 'over' || status.value === 'lost') finish('lost');
      }),
    );
  }
  numeric('lives', (now, before) => {
    if (playing() && now < before && now > 0) speak(line('lifeLost'), 'oops');
  });
  for (const name of ['level', 'wave']) {
    numeric(name, (now, before) => {
      if (playing() && now > before && now > 1) speak(line('levelUp', { level: now }), 'happy');
    });
  }
  numeric('score', (now, before) => {
    if (playing() && now > before && Math.random() < BRAG_CHANCE) {
      speak(line('brag'), 'happy', true);
    }
  });
  return () => {
    for (const stop of stops) stop();
  };
}

/** Small talk every so often while he plays; returns how to stop it. */
function smallTalk(): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    const wait = CHATTER_MIN + Math.random() * (CHATTER_MAX - CHATTER_MIN);
    timer = setTimeout(() => {
      if (useSaano.getState().phase === 'playing') speak(line('chatter'), 'talk', true);
      next();
    }, wait * 1000);
  };
  next();
  return () => clearTimeout(timer);
}

/** The game is over: react, hand it back, then ask for another. */
function finish(how: 'won' | 'lost' | 'resign'): void {
  if (useSaano.getState().phase !== 'playing') return;
  setPhase('over');
  speak(line(how), how === 'won' ? 'happy' : 'oops');
  later(RELEASE_AFTER_END, stopPlaying);
  later(AGAIN_AFTER_END, openPicker);
}

function openPicker(): void {
  launchApp(SAANO_APP);
}

const hasPicker = (windows: Record<string, WindowEntry>) =>
  Object.values(windows).some((entry) => entry.appId === SAANO_APP);

/**
 * Notices the picker being closed before a game was picked, which sends
 * him home, and the game window being closed while he plays it.
 */
function watchWindows(): void {
  unwatchWindows?.();
  unwatchWindows = useWindowsStore.subscribe((state, before) => {
    const { windowId, phase } = useSaano.getState();
    if ((phase === 'hello' || phase === 'picking') && hasPicker(before.windows)) {
      if (!hasPicker(state.windows)) dismiss();
      return;
    }
    if (!windowId || state.windows[windowId] || !before.windows[windowId]) return;
    stopPlaying();
    useSaano.setState({ windowId: null });
    if (phase !== 'playing') return;
    setPhase('over');
    speak(line('closed'), 'shock');
    later(AGAIN_AFTER_CLOSE, openPicker);
  });
}

/** Saano says goodbye and leaves; the game he played stays open. */
export function dismiss(): void {
  const { phase } = useSaano.getState();
  if (phase === 'away' || phase === 'leaving') return;
  cancelBeats();
  stopPlaying();
  unwatchWindows?.();
  unwatchWindows = null;
  setPhase('leaving');
  speak(line('bye'), 'wave');
  closePicker();
  later(AWAY_AFTER_BYE, () => {
    hush();
    useSaano.setState({ phase: 'away', pose: 'base' });
  });
}

let pokedAt = -Infinity;

/** Someone clicked him. */
export function poke(): void {
  const { phase } = useSaano.getState();
  if (phase === 'away' || phase === 'leaving' || Date.now() - pokedAt < POKE_MS) return;
  pokedAt = Date.now();
  speak(line('poke'), 'happy');
}
