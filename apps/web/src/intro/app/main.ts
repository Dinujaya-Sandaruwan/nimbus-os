import './styles.css';

import { renderFallback, webglAvailable } from '@/intro/features/fallback';
import { config } from '@/intro/shared/config';

import { type IntroHandlers, startIntro } from './intro';

export type { IntroHandlers };

/**
 * Shows the programmer's room in `container`. Pressing the PC's power button
 * starts the machine and hands the screen over to the desktop.
 */
export function showRoom(container: HTMLElement, handlers: IntroHandlers): void {
  document.body.classList.add('in-room');

  if (!webglAvailable()) {
    renderFallback(
      container,
      config.developerUrl,
      'Your browser has WebGL 2 switched off or unavailable, so the 3D room cannot be drawn.',
    );
    return;
  }

  startIntro(container, handlers).catch((error: unknown) => {
    // The room is only the way in: if it breaks, go straight to the desktop.
    console.error(error);
    document
      .querySelectorAll('.loader, .hint, .controls, .intro-curtain')
      .forEach((node) => node.remove());
    container.remove();
    document.body.classList.remove('in-room');
    handlers.onPower();
    void handlers.onHandoff();
  });
}
