import { showSkipNotice } from '@/intro/features/fallback';
import { onPhone, USE_A_COMPUTER } from '@/intro/features/phoneNotice';

import type { IntroHandlers } from './intro';

/** The shortest time the notice stays up, long enough to read, in ms. */
const READ_MS = 2500;
/** The same with the advice for a phone to read as well. */
const READ_ON_PHONE_MS = 5000;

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
  // A phone that never gets as far as the room still hears the advice the room would give.
  const phone = onPhone();
  const notice = showSkipNotice(phone ? `${reason} ${USE_A_COMPUTER}` : reason);
  document.querySelectorAll('.loader, .controls, .intro-curtain').forEach((node) => node.remove());
  container.remove();
  document.body.classList.remove('in-room');
  handlers.onPower();
  await Promise.all([
    handlers.onHandoff(false),
    new Promise((resolve) => setTimeout(resolve, phone ? READ_ON_PHONE_MS : READ_MS)),
  ]);
  await notice.hide();
}
