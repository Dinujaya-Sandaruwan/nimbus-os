/**
 * Shares the clipboard between the browser and the guest desktop, so text
 * copied on one side pastes on the other.
 *
 * Pasting into the guest: the paste shortcut is left to the browser, which
 * answers it with a paste event carrying the host clipboard (no permission
 * prompt needed). The text goes to the guest first and the shortcut's keys
 * follow once it is there; keys pressed meanwhile wait with them.
 *
 * Copying from the guest: X has no cheap way to announce clipboard changes,
 * but they only happen after the user does something, so the guest
 * clipboard is read shortly after a click or a copy shortcut and handed to
 * the browser.
 */
import { readGuestClipboard, writeGuestClipboard } from '@/system/linux/display';

/** How long keys wait for a paste event before going to the guest anyway. */
const PASTE_WAIT = 300;
/** How long after a click or copy shortcut the guest clipboard is read. */
const COPY_DELAY = 300;
/** Larger text is not shared (it travels over the serial line). */
const MAX_TEXT = 1024 * 1024;

type KeyEventLike = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

/** Ctrl+V or Command+V (with or without Shift), and Shift+Insert. */
export function isPasteShortcut(event: KeyEventLike): boolean {
  if (event.altKey) return false;
  if (event.code === 'KeyV') return event.ctrlKey || event.metaKey;
  return event.code === 'Insert' && event.shiftKey && !event.ctrlKey;
}

/** Ctrl+C or Command+C (with or without Shift), and Ctrl+Insert. */
export function isCopyShortcut(event: KeyEventLike): boolean {
  if (event.altKey) return false;
  if (event.code === 'KeyC') return event.ctrlKey || event.metaKey;
  return event.code === 'Insert' && event.ctrlKey && !event.shiftKey;
}

export class ClipboardBridge {
  /** The text last seen on both clipboards, so it is not copied back and forth. */
  private shared: string | null = null;
  private held: number[][] | null = null;
  private holdTimer: ReturnType<typeof setTimeout> | undefined;
  private copyTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly send: (codes: number[]) => void) {}

  /** Sends scancodes to the guest, after any paste being prepared. */
  keys(codes: number[]): void {
    if (this.held) this.held.push(codes);
    else this.send(codes);
  }

  /** Call on the paste shortcut's keydown, before sending its keys. */
  holdForPaste(): void {
    this.held ??= [];
    clearTimeout(this.holdTimer);
    this.holdTimer = setTimeout(this.release, PASTE_WAIT);
  }

  /** The browser's paste event for the shortcut. */
  async paste(text: string): Promise<void> {
    if (text && text.length <= MAX_TEXT && text !== this.shared) {
      this.shared = text;
      await writeGuestClipboard(text).catch(() => undefined);
    }
    this.release();
  }

  /** Call after a click or a copy shortcut in the guest. */
  copySoon(): void {
    clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => void this.copy(), COPY_DELAY);
  }

  dispose(): void {
    clearTimeout(this.copyTimer);
    this.release();
  }

  private release = () => {
    clearTimeout(this.holdTimer);
    const held = this.held;
    this.held = null;
    for (const codes of held ?? []) this.send(codes);
  };

  private async copy() {
    const text = await readGuestClipboard().catch(() => '');
    if (!text || text.length > MAX_TEXT || text === this.shared) return;
    try {
      // Fails when the page lost focus in the meantime; the next click
      // tries again.
      await navigator.clipboard.writeText(text);
      this.shared = text;
    } catch {
      // Nothing to do.
    }
  }
}
