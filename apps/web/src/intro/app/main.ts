import './styles.css';

import { webglAvailable } from '@/intro/features/fallback';

import { type IntroHandlers, startIntro } from './intro';
import { SKIP_REASONS, skipToDesktop } from './skip';

export type { IntroHandlers };

/**
 * Shows the programmer's room in `container`. Pressing the PC's power button
 * starts the machine and hands the screen over to the desktop. A device that
 * cannot draw the room goes straight to the desktop instead.
 */
export function showRoom(container: HTMLElement, handlers: IntroHandlers): void {
  document.body.classList.add('in-room');

  // `?webgl=none` tries the way in for a browser without WebGL 2, in development.
  const noWebgl =
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('webgl') === 'none';
  if (noWebgl || !webglAvailable()) {
    void skipToDesktop(container, handlers, SKIP_REASONS.noWebgl);
    return;
  }

  startIntro(container, handlers).catch((error: unknown) => {
    // The room is only the way in: if it breaks, go straight to the desktop.
    console.error(error);
    void skipToDesktop(container, handlers, SKIP_REASONS.failed);
  });
}
