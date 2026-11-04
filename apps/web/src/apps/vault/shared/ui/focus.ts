import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

const SHELL = '[data-vault-shell]';
const PANE = '[data-pane-focus]';
const MENU = '[role="menu"]';

const isTextField = (element: Element) =>
  element instanceof HTMLInputElement ||
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLElement && element.isContentEditable) ||
  element.getAttribute('contenteditable') === 'true';

/** Nowhere at all, or in a menu that's on its way out: the keyboard is up for grabs. */
const isAdrift = (active: Element | null) =>
  !active || active === document.body || active.closest(MENU) !== null;

/** Whether the keyboard can be moved to this element without taking it from something. */
function mayTake(element: HTMLElement, gently: boolean) {
  const active = document.activeElement;
  if (isAdrift(active) || !active) return true;
  // Another window has it, and is left alone.
  const shell = element.closest(SHELL);
  if (shell && !shell.contains(active)) return false;
  return !(gently && isTextField(active));
}

export interface TakeFocusOptions {
  /** Select what's in the field too. */
  select?: boolean;
  /** Leave the keyboard where it is if someone is typing in another field. */
  gently?: boolean;
}

/**
 * Moves the keyboard to an element, and looks again on the next frame, as a menu that
 * has just closed can drop focus to the page after its action has run.
 */
export function takeFocus(element: HTMLElement, { select, gently = false }: TakeFocusOptions = {}) {
  if (!mayTake(element, gently)) return;
  const go = () => {
    element.focus({ preventScroll: true });
    if (select && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
      element.select();
    }
  };
  go();
  requestAnimationFrame(() => {
    if (element.isConnected && isAdrift(document.activeElement)) go();
  });
}

/** Gives the keyboard to whatever the window is showing: the note, or the home pane. */
export function focusPane(from: Element | null) {
  const pane = from?.closest(SHELL)?.querySelector(PANE);
  if (pane instanceof HTMLElement) takeFocus(pane, { gently: true });
}

/**
 * Holds the keyboard in a modal box's field for as long as it's open, then gives it back
 * to where it came from. `focused` says whether this window is the one being typed in.
 *
 * While open, focus landing elsewhere in the window is pulled back: the note behind can
 * finish opening and focus itself. A key pressed with focus lost to the page is caught
 * before it does anything, so the box gets it.
 */
export function useModalFocus(
  field: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLElement | null>,
  focused: boolean,
) {
  // Read while rendering, as by the time effects run the field has taken focus.
  const [before] = useState(() => document.activeElement);

  useLayoutEffect(() => {
    const input = field.current;
    const box = panel.current;
    if (!input || !box) return;
    takeFocus(input);
    const shell = input.closest(SHELL);
    const inWindow = (element: Element) => !shell || shell.contains(element);

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof Element && !box.contains(target) && inWindow(target)) input.focus();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const active = document.activeElement;
      if (!focused || (active && box.contains(active))) return;
      if (active && active !== document.body && !inWindow(active)) return;
      input.focus();
      // This press is already bound for the page, so Escape would do nothing. Text still lands in
      // the field, as that's the browser's next step and looks where the focus is now.
      event.stopPropagation();
      const again = new KeyboardEvent('keydown', event);
      input.dispatchEvent(again);
      if (again.defaultPrevented) event.preventDefault();
    };
    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, [field, panel, focused]);

  useEffect(() => {
    const input = field.current;
    const shell = input?.closest(SHELL) ?? null;
    return () => {
      // React's StrictMode rehearses an unmount with everything still in place, and
      // giving focus back then would leave the note taking the typing behind the box.
      if (input?.isConnected) return;
      // Whatever has just appeared in its place may have taken the keyboard already.
      if (!isAdrift(document.activeElement)) return;
      const usable =
        before instanceof HTMLElement &&
        before.isConnected &&
        before !== document.body &&
        !before.closest(MENU) &&
        (!shell || shell.contains(before));
      if (usable) before.focus({ preventScroll: true });
      else focusPane(shell);
    };
  }, [field, before]);
}
