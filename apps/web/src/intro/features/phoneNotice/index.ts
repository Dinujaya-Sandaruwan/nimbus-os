import './phoneNotice.css';

import { find } from '@/intro/shared/dom';

/** The advice itself, also given when a phone goes straight to the desktop. */
export const USE_A_COMPUTER = 'To get the full experience, use a computer or laptop.';

/** A screen whose short side is below this, in CSS pixels, is a phone's; tablets start around 600. */
const PHONE_SHORT_SIDE = 600;
const SEEN_KEY = 'pepol.room.phone-notice-seen';

/**
 * Touch alone would catch touchscreen laptops, and size alone a small desktop
 * window, so a phone takes both. The screen is measured, not the window, so a
 * phone counts the same in either orientation.
 */
export function isPhoneScreen(width: number, height: number, coarsePointer: boolean): boolean {
  return coarsePointer && Math.min(width, height) < PHONE_SHORT_SIDE;
}

export function onPhone(): boolean {
  return isPhoneScreen(
    window.screen.width,
    window.screen.height,
    window.matchMedia('(pointer: coarse)').matches,
  );
}

function seenThisSession(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Without storage it just asks again after a reload.
  }
}

export interface PhoneNotice {
  /** Takes the notice off the page, for when the room goes away with it still up. */
  dispose(): void;
}

/**
 * Tells a visitor on a phone that the room and the desktop are made for a
 * bigger screen. It sits over the room until they choose to carry on, once a
 * session. Nothing behind it can be pressed meanwhile, because the dialog is modal.
 */
export function showPhoneNotice(): PhoneNotice {
  const root = document.createElement('dialog');
  root.className = 'phone-notice';
  root.tabIndex = -1;
  root.setAttribute('aria-labelledby', 'phone-notice-title');
  root.setAttribute('aria-describedby', 'phone-notice-body');
  root.innerHTML = `
    <div class="phone-notice__card">
      <svg class="phone-notice__icon" viewBox="0 0 48 32" aria-hidden="true">
        <rect x="8" y="2" width="32" height="22" rx="2.5" />
        <path d="M2 28h44" />
      </svg>
      <p class="phone-notice__eyebrow">PEPOL OS</p>
      <h2 class="phone-notice__title" id="phone-notice-title">Best on a computer</h2>
      <p class="phone-notice__lead" id="phone-notice-body"></p>
      <p class="phone-notice__body">
        Pepol OS is a whole desktop, with windows, apps and a terminal. On a phone it can feel
        cramped or slow.
      </p>
      <button class="phone-notice__continue" type="button">Continue on this phone</button>
    </div>`;
  find(root, '.phone-notice__lead', HTMLElement).textContent = USE_A_COMPUTER;
  find(root, '.phone-notice__continue', HTMLButtonElement).addEventListener('click', () => {
    root.close();
  });
  // Also how Escape ends it, on a phone with a keyboard attached.
  root.addEventListener('close', rememberSeen);
  document.body.append(root);
  if (!seenThisSession()) {
    root.showModal();
    // Off the button, where a focus ring would look pressed before any tap.
    root.focus();
  }
  return {
    dispose() {
      root.remove();
    },
  };
}
