/** What each key does on the player, apart from the handler so that it can be tested and listed. */

export type PlayerAction =
  | { kind: 'toggle' }
  | { kind: 'seek'; by: number }
  | { kind: 'percent'; to: number }
  | { kind: 'volume'; by: number }
  | { kind: 'mute' }
  | { kind: 'fullscreen' }
  | { kind: 'speed'; by: number }
  | { kind: 'speedReset' }
  | { kind: 'frame'; by: number }
  | { kind: 'next' }
  | { kind: 'previous' }
  | { kind: 'chapter'; by: number }
  | { kind: 'loop' }
  | { kind: 'fit' }
  | { kind: 'pip' }
  | { kind: 'screenshot' }
  | { kind: 'stats' }
  | { kind: 'help' }
  | { kind: 'subtitles' }
  | { kind: 'subtitleDelay'; by: number }
  | { kind: 'subtitleSize'; by: number };

export interface SeekRun {
  total: number;
  at: number;
}

/** Quick presses the same way add up, so the toast says how far they went between them. */
export function stepSeekRun(before: SeekRun, by: number, now: number, within = 1400): SeekRun {
  const continues = now - before.at < within && Math.sign(before.total) === Math.sign(by);
  return { total: continues ? before.total + by : by, at: now };
}

/** How far one movement of the wheel changes the volume: a notch of a mouse's wheel is 5%. */
export function wheelVolumeStep(deltaY: number, deltaMode: number): number {
  const pixels = deltaMode === 0 ? deltaY : deltaY * 33;
  return -pixels / 2000;
}

export function actionForKey(event: {
  key: string;
  shiftKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
}): PlayerAction | null {
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  const { key } = event;
  const lower = key.toLowerCase();
  if (/^[0-9]$/.test(key)) return { kind: 'percent', to: Number(key) * 10 };
  switch (lower) {
    case ' ':
    case 'k':
      return { kind: 'toggle' };
    case 'arrowleft':
      return { kind: 'seek', by: event.shiftKey ? -30 : -5 };
    case 'arrowright':
      return { kind: 'seek', by: event.shiftKey ? 30 : 5 };
    case 'j':
      return { kind: 'seek', by: -10 };
    case 'l':
      return { kind: 'seek', by: 10 };
    case 'arrowup':
      return { kind: 'volume', by: 0.05 };
    case 'arrowdown':
      return { kind: 'volume', by: -0.05 };
    case 'm':
      return { kind: 'mute' };
    case 'f':
      return { kind: 'fullscreen' };
    case '[':
      return { kind: 'speed', by: -1 };
    case ']':
      return { kind: 'speed', by: 1 };
    case '\\':
      return { kind: 'speedReset' };
    case ',':
      return { kind: 'frame', by: -1 };
    case '.':
      return { kind: 'frame', by: 1 };
    case 'n':
      return event.shiftKey ? { kind: 'previous' } : { kind: 'next' };
    case 'pageup':
      return { kind: 'chapter', by: -1 };
    case 'pagedown':
      return { kind: 'chapter', by: 1 };
    case 'b':
      return { kind: 'loop' };
    case 'a':
      return { kind: 'fit' };
    case 'p':
      return { kind: 'pip' };
    case 's':
      return { kind: 'screenshot' };
    case 'i':
      return { kind: 'stats' };
    case '?':
    case '/':
      return { kind: 'help' };
    case 'c':
      return { kind: 'subtitles' };
    case 'g':
      return { kind: 'subtitleDelay', by: -0.25 };
    case 'h':
      return { kind: 'subtitleDelay', by: 0.25 };
    case '-':
      return { kind: 'subtitleSize', by: -0.1 };
    case '=':
    case '+':
      return { kind: 'subtitleSize', by: 0.1 };
    default:
      return null;
  }
}

/** The list the help panel shows. */
export const KEY_HELP: { keys: string; what: string }[] = [
  { keys: 'Space or K', what: 'Play or pause' },
  { keys: 'F or double-click', what: 'Full screen' },
  { keys: '← →', what: 'Back or forward 5 seconds' },
  { keys: 'Shift ← →', what: 'Back or forward 30 seconds' },
  { keys: 'J L', what: 'Back or forward 10 seconds' },
  { keys: '↑ ↓', what: 'Volume' },
  { keys: 'M', what: 'Mute' },
  { keys: '0 to 9', what: 'Jump to that tenth of the film' },
  { keys: 'Page Up, Page Down', what: 'Previous or next chapter' },
  { keys: 'N, Shift N', what: 'Next or previous video' },
  { keys: '[ ] \\', what: 'Slower, faster, normal speed' },
  { keys: ', .', what: 'One frame back or forward' },
  { keys: 'C', what: 'Next subtitles, or off' },
  { keys: 'G H', what: 'Subtitles earlier or later' },
  { keys: '- +', what: 'Subtitles smaller or larger' },
  { keys: 'B', what: 'Set loop start, end, then clear' },
  { keys: 'A', what: 'Fit, fill or stretch the picture' },
  { keys: 'P', what: 'Picture in picture' },
  { keys: 'S', what: 'Save a picture of this frame' },
  { keys: 'I', what: 'Playback details' },
  { keys: '?', what: 'These keys' },
];

/** The key for each button that has one, as the buttons' tooltips name it. */
export const KEY_HINTS = {
  toggle: 'Space',
  previous: 'Shift N',
  next: 'N',
  back: 'J',
  forward: 'L',
  mute: 'M',
  subtitles: 'C',
  chapters: 'Page Up, Page Down',
  pip: 'P',
  fullscreen: 'F',
} as const;

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** The next speed on the list. One set on the slider goes to the nearest on the way. */
export function stepSpeed(speed: number, by: number): number {
  const found =
    by > 0 ? SPEEDS.find((value) => value > speed) : SPEEDS.findLast((value) => value < speed);
  return found ?? speed;
}

export interface LoopRange {
  a: number | null;
  b: number | null;
}

/** Start, then end, then clear. An end before the start is taken as the start again. */
export function stepLoop(loop: LoopRange, time: number): LoopRange {
  if (loop.a === null) return { a: time, b: null };
  if (loop.b === null) return time > loop.a ? { a: loop.a, b: time } : { a: time, b: null };
  return { a: null, b: null };
}
