import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { isPhoneScreen, showPhoneNotice } from './index';

describe('isPhoneScreen', () => {
  it.each([
    ['a phone upright', 390, 844, true, true],
    ['a phone on its side', 844, 390, true, true],
    ['a large phone', 480, 1040, true, true],
    ['a tablet', 820, 1180, true, false],
    ['a touchscreen laptop', 1366, 768, true, false],
    ['a laptop', 1440, 900, false, false],
    ['a small screen with a mouse', 500, 400, false, false],
  ])('%s', (_name, width, height, coarse, expected) => {
    expect(isPhoneScreen(width, height, coarse)).toBe(expected);
  });
});

describe('showPhoneNotice', () => {
  const dialog = () => document.querySelector('dialog.phone-notice');
  const press = () => {
    document.querySelector<HTMLButtonElement>('.phone-notice__continue')?.click();
  };

  beforeEach(() => {
    sessionStorage.clear();
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('gives the advice, and carrying on takes it away', () => {
    showPhoneNotice();
    expect(dialog()?.hasAttribute('open')).toBe(true);
    expect(dialog()?.textContent).toContain('use a computer or laptop');
    press();
    expect(dialog()?.hasAttribute('open')).toBe(false);
  });

  it('asks once a session', () => {
    showPhoneNotice().dispose();
    expect(sessionStorage.length).toBe(0);
    showPhoneNotice();
    press();
    document.body.replaceChildren();
    showPhoneNotice();
    expect(dialog()?.hasAttribute('open')).toBe(false);
  });

  it('leaves the page with the room', () => {
    showPhoneNotice().dispose();
    expect(dialog()).toBeNull();
  });
});
