import {
  BOOT_LOCKUP_HEIGHT,
  LOCKUP_HEIGHT,
  LOCKUP_PIECES,
  LOCKUP_WIDTH,
} from '@/intro/shared/brandArt';
import { config } from '@/intro/shared/config';

/** The boot screen's lockup, at the size `shell/boot/BootScreen.tsx` draws it. */
const MARK = `<svg width="${(BOOT_LOCKUP_HEIGHT * LOCKUP_WIDTH) / LOCKUP_HEIGHT}" height="${BOOT_LOCKUP_HEIGHT}" viewBox="0 0 ${LOCKUP_WIDTH} ${LOCKUP_HEIGHT}" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
  ${LOCKUP_PIECES.map(({ x, y, d }) => `<path transform="translate(${x} ${y})" d="${d}" />`).join('')}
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
