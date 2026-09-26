/**
 * Desktop entries (.desktop files), which programs install to appear in
 * application menus. Only what the Launcher needs is read; see the
 * freedesktop.org Desktop Entry Specification.
 */

export interface DesktopEntry {
  /** The file name without ".desktop", e.g. "org.gnome.Calculator". */
  id: string;
  name: string;
  genericName?: string;
  comment?: string;
  /** The command line, with its field codes (%f, %U, ...) removed. */
  exec: string;
  /** An icon name, or an absolute path. */
  icon?: string;
  /** Runs in a terminal. */
  terminal: boolean;
  keywords: string[];
  categories: string[];
  /** The WM_CLASS its windows have, when it differs from the id. */
  wmClass?: string;
  /** Folder to run it in. */
  path?: string;
}

const ESCAPES: Record<string, string> = { s: ' ', n: '\n', t: '\t', r: '\r', '\\': '\\' };

function unescape(value: string): string {
  return value.replace(/\\(.)/g, (match, char: string) => ESCAPES[char] ?? match);
}

function list(value: string | undefined): string[] {
  if (!value) return [];
  // Items end at unescaped semicolons.
  return value
    .split(/(?<!\\);/)
    .map((item) => unescape(item.replace(/\\;/g, ';')).trim())
    .filter(Boolean);
}

/** Removes the field codes that stand for files, URLs and the like. */
export function stripFieldCodes(exec: string): string {
  return exec.replace(/%%|\s*%[fFuUdDnNickvm]/g, (code) => (code === '%%' ? '%' : '')).trim();
}

/**
 * Reads a desktop entry, or returns null for anything the Launcher should
 * not list: other entry types, hidden entries and those meant only for
 * particular desktops.
 */
export function parseDesktopEntry(id: string, text: string): DesktopEntry | null {
  const keys = new Map<string, string>();
  let inMain = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('[')) {
      inMain = line === '[Desktop Entry]';
      continue;
    }
    if (!inMain) continue;
    const equals = line.indexOf('=');
    if (equals <= 0) continue;
    const key = line.slice(0, equals).trim();
    // Translations (Name[de]) are skipped; the untranslated value is used.
    if (key.includes('[')) continue;
    if (!keys.has(key)) keys.set(key, line.slice(equals + 1).trim());
  }

  const flag = (key: string) => keys.get(key) === 'true';
  const read = (key: string) => {
    const value = keys.get(key);
    return value ? unescape(value) : undefined;
  };

  if ((keys.get('Type') ?? 'Application') !== 'Application') return null;
  if (flag('NoDisplay') || flag('Hidden') || keys.has('OnlyShowIn')) return null;
  const name = read('Name');
  const exec = keys.get('Exec');
  if (!name || !exec) return null;
  const command = stripFieldCodes(unescape(exec));
  if (!command) return null;

  return {
    id,
    name,
    genericName: read('GenericName'),
    comment: read('Comment'),
    exec: command,
    icon: read('Icon'),
    terminal: flag('Terminal'),
    keywords: list(keys.get('Keywords')),
    categories: list(keys.get('Categories')),
    wmClass: read('StartupWMClass'),
    path: read('Path'),
  };
}

/** The program an entry runs, e.g. "xterm" for "env LANG=C /usr/bin/xterm -ls". */
export function programOf(exec: string): string {
  const words = exec.match(/"[^"]*"|\S+/g) ?? [];
  let index = 0;
  if (words[index] === 'env') {
    index++;
    while (words[index]?.includes('=') || words[index]?.startsWith('-')) index++;
  }
  const word = (words[index] ?? '').replace(/^"|"$/g, '');
  return word.slice(word.lastIndexOf('/') + 1);
}
