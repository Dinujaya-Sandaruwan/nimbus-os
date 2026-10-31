import './fallback.css';

import { find } from '@/intro/shared/dom';

export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

/**
 * Plain page for browsers that cannot draw the room. It carries the notice's
 * message, since a device without WebGL 2 will not run the OS either.
 */
export function renderFallback(container: HTMLElement, developerUrl: string, reason: string): void {
  const root = document.createElement('section');
  root.className = 'fallback';
  root.innerHTML = `
    <div class="fallback__card">
      <p class="fallback__eyebrow">NIMBUS OS · BEFORE YOU BOOT</p>
      <h2 class="fallback__title">This browser can't open the room.</h2>
      <p class="fallback__body"></p>
      <p class="fallback__body">Nimbus OS is a full operating system that runs inside the browser. It needs a desktop or laptop with a recent browser and hardware graphics.</p>
      <a class="fallback__link" rel="noopener" target="_blank">About the developer →</a>
    </div>`;
  find(root, '.fallback__body', HTMLElement).textContent = reason;
  find(root, '.fallback__link', HTMLAnchorElement).href = developerUrl;
  container.replaceChildren(root);
}
