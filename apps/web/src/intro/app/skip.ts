import { showSkipNotice } from '@/intro/features/fallback';

import type { IntroHandlers } from './intro';

/** The shortest time the notice stays up, long enough to read, in ms. */
const READ_MS = 2500;

/** Why the room was skipped, as the notice tells the visitor. */
export const SKIP_REASONS = {
  noWebgl: "This browser can't draw the 3D room: WebGL 2 is switched off or unavailable.",
  failed: "The 3D room couldn't start on this device.",
  slow: 'This device is too slow to draw the 3D room smoothly.',
  lost: 'The graphics card stopped drawing the 3D room.',
} as const;

/**
 * Hands the screen to the desktop without the room, the way the power
 * button does, behind a short notice saying why. Whatever the room left on
 * the page goes; free the room's GPU work first if it got that far.
 */
export async function skipToDesktop(
  container: HTMLElement,
  handlers: IntroHandlers,
  reason: string,
): Promise<void> {
  const notice = showSkipNotice(reason);
  document.querySelectorAll('.loader, .controls, .intro-curtain').forEach((node) => node.remove());
  container.remove();
  document.body.classList.remove('in-room');
  handlers.onPower();
  await Promise.all([handlers.onHandoff(false), new Promise((resolve) => setTimeout(resolve, READ_MS))]);
  await notice.hide();
}
