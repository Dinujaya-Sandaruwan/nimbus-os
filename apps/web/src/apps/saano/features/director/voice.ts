/**
 * Saano's voice: one line at a time in his bubble, held long enough to
 * read, with a pose to say it in. Passing remarks give way to whatever was
 * just said, so he chats without chattering.
 */
import type { Pose } from '@/apps/saano/shared/poses';
import { useSaano, type Phase } from '@/apps/saano/shared/store';

/** A passing remark waits this long after the last line. */
const QUIET_MS = 7000;

let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastAt = -Infinity;

/** How he stands between lines. */
export function restPose(phase: Phase): Pose {
  if (phase === 'playing') return 'play';
  if (phase === 'leaving') return 'wave';
  return 'base';
}

/** How long a line stays up: time to type it out, then to read it. */
export function holdFor(text: string): number {
  return 1600 + text.length * 65;
}

/**
 * Says a line. A `passing` remark is skipped (returning false) while
 * another line is up or was said a moment ago.
 */
export function speak(text: string, pose: Pose = 'talk', passing = false): boolean {
  const now = Date.now();
  if (passing && (useSaano.getState().speech || now - lastAt < QUIET_MS)) return false;
  lastAt = now;
  clearTimeout(timer);
  useSaano.setState({ speech: { id: nextId++, text }, pose });
  timer = setTimeout(() => {
    useSaano.setState((s) => ({ speech: null, pose: restPose(s.phase) }));
  }, holdFor(text));
  return true;
}

/** Stops talking at once. */
export function hush(): void {
  clearTimeout(timer);
  lastAt = -Infinity;
  useSaano.setState({ speech: null });
}
