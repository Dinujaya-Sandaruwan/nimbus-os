import { focusPane, takeFocus } from './focus';

/** Keeps what's typed safe for the moment before the field it's meant for exists. */
export interface TypingHold {
  /** What was typed; the hold is over, and the field taking over should take focus now. */
  take(): string;
  /** Nothing is coming after all, so the keyboard goes back to where it was. */
  drop(): void;
}

/**
 * A new note takes a moment to exist, and until its title does the keyboard has to be somewhere.
 * Left alone it stays in the note before, where words would be written into the wrong file.
 */
export function holdTyping(shell: Element | null): TypingHold {
  const before = document.activeElement;
  const field = document.createElement('textarea');
  field.setAttribute('data-typing-hold', '');
  field.setAttribute('aria-label', 'New note name');
  field.tabIndex = -1;
  field.spellcheck = false;
  Object.assign(field.style, {
    position: 'absolute',
    width: '1px',
    height: '1px',
    opacity: '0',
    pointerEvents: 'none',
  });
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') event.preventDefault();
  });
  (shell ?? document.body).append(field);
  takeFocus(field);
  // A palette or menu that has just run this gives focus back as it closes, after this point.
  requestAnimationFrame(() => {
    if (field.isConnected) takeFocus(field);
  });

  return {
    take() {
      const typed = field.value;
      field.remove();
      return typed;
    },
    drop() {
      field.remove();
      if (before instanceof HTMLElement && before.isConnected && before !== document.body) {
        before.focus({ preventScroll: true });
      } else {
        focusPane(shell);
      }
    },
  };
}

/** The name is the first line. Past a Return, the rest is for the note itself. */
export function splitTyped(typed: string): { name: string; body: string | null } {
  const end = typed.indexOf('\n');
  return end < 0
    ? { name: typed, body: null }
    : { name: typed.slice(0, end), body: typed.slice(end + 1) };
}
