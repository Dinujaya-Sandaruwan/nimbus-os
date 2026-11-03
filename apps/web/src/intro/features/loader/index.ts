import './loader.css';

import { BOOT_CHASE, BOOT_MARK, bootPhase } from '@/intro/shared/bootArt';
import { find } from '@/intro/shared/dom';

/** The boot screen, taking over from index.html's splash; fades away once the room is ready. */
export function createLoader(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'boot-stage loader';
  root.style.setProperty('--boot-phase', bootPhase());
  root.innerHTML = `
    <div class="boot-center">
      ${BOOT_MARK}
      <div class="boot-track" aria-hidden="true"><div class="boot-fill"></div></div>
    </div>
    <div class="boot-status">
      ${BOOT_CHASE}
      <p class="boot-status-text" role="status"></p>
    </div>`;
  container.append(root);
  const label = find(root, '.boot-status-text', HTMLElement);
  const bar = find(root, '.boot-fill', HTMLElement);

  return {
    progress(text: string, fraction: number): void {
      label.textContent = text;
      bar.style.transform = `scaleX(${Math.min(Math.max(fraction, 0), 1)})`;
    },
    done(): Promise<void> {
      bar.style.transform = 'scaleX(1)';
      root.classList.add('is-done');
      return new Promise((resolve) => {
        window.setTimeout(() => {
          root.remove();
          resolve();
        }, 900);
      });
    },
    remove(): void {
      root.remove();
    },
  };
}

/**
 * Hands the main thread back to the browser for a moment, without waiting for
 * a frame: input and the loader's own animation get a turn between slices of
 * work. `scheduler.yield` where there is one, else a message, which (unlike
 * setTimeout) isn't clamped to 4 ms once calls nest.
 */
export function yieldToPage(): Promise<void> {
  const { scheduler } = globalThis as { scheduler?: { yield?: () => Promise<void> } };
  if (scheduler?.yield) return scheduler.yield();
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(null);
  });
}

/** Lets the browser paint the loader between heavy synchronous build steps. */
export function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}
