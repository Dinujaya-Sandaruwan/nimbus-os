/**
 * The line at the top of the note being read, for the outline to follow. It changes
 * on every scroll, so it sits outside React and only those that care listen.
 */
export class TopLine {
  line = 0;
  private listeners = new Set<() => void>();

  set = (line: number) => {
    if (line === this.line) return;
    this.line = line;
    for (const listener of this.listeners) listener();
  };

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

/** How far down the view a heading counts as having been reached. */
export const READING_LINE = 1 / 3;

/** Past the last line there's no more to scroll, so the last heading is the one being read. */
export const NOTE_END = Number.MAX_SAFE_INTEGER;
