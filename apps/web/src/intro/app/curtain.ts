import { BOOT_CHASE, BOOT_MARK, bootPhase } from '@/intro/shared/bootArt';
import { config } from '@/intro/shared/config';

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
  curtain.className = 'boot-stage intro-curtain';
  curtain.style.setProperty('--boot-phase', bootPhase());
  curtain.style.setProperty('--panel-above', `${-panel.above}px`);
  curtain.style.setProperty('--panel-scale', String(panel.scale));
  curtain.innerHTML = `<div class="intro-curtain-stack">
    ${BOOT_MARK}
    <div class="boot-track"><div class="boot-fill intro-curtain-fill"></div></div>
  </div>
  <div class="boot-status intro-curtain-status">${BOOT_CHASE}<p class="boot-status-text"></p></div>`;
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
