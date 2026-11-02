import { config } from '@/intro/shared/config';

/**
 * The boot screen's mark. The intro imports nothing from the OS, so these are
 * copies of the shapes and layout in `components/brand/NimbusLogo.tsx` and
 * `shell/boot/BootScreen.tsx`.
 */
const MARK = `<svg width="92" height="92" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
  <circle cx="21" cy="38" r="12" /><circle cx="35.5" cy="28" r="16.5" /><circle cx="48.5" cy="39.5" r="10" />
  <rect x="9" y="37" width="49.5" height="18" rx="9" />
  <path d="M52 6.5c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z" />
</svg>`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Where the panel's mark sits and how big, as the camera arrives, for the curtain's to start on top of it. */
export interface PanelMark {
  /** How far above the middle of the page the mark and bar sit, in pixels. */
  above: number;
  /** The mark's size as a share of the boot screen's. */
  scale: number;
}

/**
 * Fades the page to the boot screen as the camera reaches the monitor. Its mark
 * and bar start exactly over the panel's, so the fade shows one of each, then
 * settle into the boot screen's place as the bar moves on: the visitor sees one
 * boot, not a black gap between two. The desktop mounts underneath once
 * `settled`. The bar stops where `BootScreen` picks it up (`CARRIED_PROGRESS`).
 */
export function dropCurtain(panel: PanelMark): {
  settled: Promise<unknown>;
  lift(): Promise<void>;
} {
  const curtain = document.createElement('div');
  curtain.className = 'intro-curtain';
  curtain.style.setProperty('--panel-above', `${-panel.above}px`);
  curtain.style.setProperty('--panel-scale', String(panel.scale));
  curtain.innerHTML = `<div class="intro-curtain-stack">
    <div class="intro-curtain-mark">${MARK}</div>
    <div class="intro-curtain-track"><div class="intro-curtain-fill"></div></div>
  </div>`;
  document.body.append(curtain);
  curtain.getBoundingClientRect();
  curtain.classList.add('is-down');
  return {
    settled: sleep(config.curtainSettledMs),
    async lift() {
      curtain.classList.add('is-lifting');
      curtain.classList.remove('is-down');
      await sleep(config.curtainFadeMs);
      curtain.remove();
    },
  };
}
