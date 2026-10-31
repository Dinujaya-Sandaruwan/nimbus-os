import './loader.css';

import { find } from '@/intro/shared/dom';

/** Full-screen loading card with a progress bar; fades away once the room is ready. */
export function createLoader(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'loader';
  root.setAttribute('role', 'status');
  root.innerHTML = `
    <div class="loader__inner">
      <p class="loader__brand">NIMBUS<span>OS</span></p>
      <p class="loader__label">Switching off the big light…</p>
      <div class="loader__bar" aria-hidden="true"><span></span></div>
    </div>`;
  container.append(root);
  const label = find(root, '.loader__label', HTMLElement);
  const bar = find(root, '.loader__bar span', HTMLElement);

  return {
    progress(text: string, fraction: number): void {
      label.textContent = `${text}…`;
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

/** Lets the browser paint the loader between heavy synchronous build steps. */
export function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}
