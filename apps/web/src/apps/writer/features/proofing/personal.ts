const KEY = 'nimbus.writer.dictionary';
const CHECK_KEY = 'nimbus.writer.checkSpelling';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Without storage, what was added lasts until the page closes.
  }
}

function saved(): Set<string> {
  try {
    const list: unknown = JSON.parse(read(KEY) ?? '[]');
    return new Set(Array.isArray(list) ? list.filter((w) => typeof w === 'string') : []);
  } catch {
    return new Set();
  }
}

/** The words the user added, for good, and ignored, until the page closes. */
let personal: Set<string> | null = null;
const ignored = new Set<string>();
let checking: boolean | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const fold = (word: string) => word.toLowerCase();

/** Hears of words added or ignored, to take their squiggles away. */
export function onAcceptedChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isAccepted(word: string): boolean {
  personal ??= saved();
  return personal.has(fold(word)) || ignored.has(fold(word));
}

export function addToDictionary(word: string): void {
  personal ??= saved();
  personal.add(fold(word));
  write(KEY, JSON.stringify([...personal]));
  changed();
}

export function ignoreAll(word: string): void {
  ignored.add(fold(word));
  changed();
}

/** Whether words are underlined as they're typed. */
export function checksAsYouType(): boolean {
  checking ??= read(CHECK_KEY) !== 'off';
  return checking;
}

export function setChecksAsYouType(on: boolean): void {
  checking = on;
  write(CHECK_KEY, on ? 'on' : 'off');
  changed();
}

/** Back to nothing added, for tests. */
export function resetPersonal(): void {
  personal = new Set();
  ignored.clear();
  checking = true;
  listeners.clear();
}
