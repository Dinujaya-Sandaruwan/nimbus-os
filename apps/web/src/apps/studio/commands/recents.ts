/** The files last opened or saved in Studio, newest first, for the start page. */
const KEY = 'nimbus.studio.recent';
const LIMIT = 8;

export function recentFiles(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberFile(path: string): void {
  try {
    const next = [path, ...recentFiles().filter((p) => p !== path)].slice(0, LIMIT);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Without storage the list just stays as it was.
  }
}
