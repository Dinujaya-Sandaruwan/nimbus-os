import './fallback.css';

import { find } from '@/intro/shared/dom';

/** How long the notice's fade out takes, in ms; matches fallback.css. */
const FADE_MS = 400;

export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

export interface SkipNotice {
  /** Fades the notice out and removes it. */
  hide(): Promise<void>;
}

/**
 * A short notice, over everything, for a device that cannot draw the room:
 * why, and that the desktop is starting instead, with a spinner while it
 * does, so the wait never shows a blank screen.
 */
export function showSkipNotice(reason: string): SkipNotice {
  const root = document.createElement('section');
  root.className = 'skip-notice';
  root.setAttribute('role', 'status');
  root.innerHTML = `
    <div class="skip-notice__card">
      <p class="skip-notice__eyebrow">NIMBUS OS</p>
      <h2 class="skip-notice__title">Going straight to the desktop</h2>
      <p class="skip-notice__body"></p>
      <p class="skip-notice__status">
        <span class="skip-notice__spinner" aria-hidden="true"></span>
        Starting Nimbus OS…
      </p>
    </div>`;
  find(root, '.skip-notice__body', HTMLElement).textContent = reason;
  document.body.append(root);
  return {
    async hide() {
      root.classList.add('is-leaving');
      await new Promise((resolve) => setTimeout(resolve, FADE_MS));
      root.remove();
    },
  };
}
