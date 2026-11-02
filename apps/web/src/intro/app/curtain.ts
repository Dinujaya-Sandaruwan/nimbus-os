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

/**
 * Fades the page to the boot screen as the camera reaches the monitor, its mark
 * in the boot screen's place and its bar moving on from the panel's: the visitor
 * sees one boot, not a black gap between two. The desktop mounts underneath.
 * The bar stops where `BootScreen` picks it up (`CARRIED_PROGRESS`).
 */
export function dropCurtain(): { lift(): Promise<void> } {
  const curtain = document.createElement('div');
  curtain.className = 'intro-curtain';
  curtain.innerHTML = `<div class="intro-curtain-stack">
    <div class="intro-curtain-mark">${MARK}</div>
    <div class="intro-curtain-track"><div class="intro-curtain-fill"></div></div>
  </div>`;
  document.body.append(curtain);
  curtain.getBoundingClientRect();
  curtain.classList.add('is-down');
  return {
    async lift() {
      curtain.classList.add('is-lifting');
      curtain.classList.remove('is-down');
      await sleep(config.curtainFadeMs);
      curtain.remove();
    },
  };
}
