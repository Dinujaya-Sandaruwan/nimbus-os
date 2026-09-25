/** Path helpers for the Linux filesystem, shared by the UI. */

export function normalize(path: string): string {
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return `/${parts.join('/')}`;
}

export function dirname(path: string): string {
  const normalized = normalize(path);
  const index = normalized.lastIndexOf('/');
  return index <= 0 ? '/' : normalized.slice(0, index);
}

export function basename(path: string): string {
  const normalized = normalize(path);
  return normalized.slice(normalized.lastIndexOf('/') + 1);
}

export function join(...parts: string[]): string {
  return normalize(parts.join('/'));
}

/** "report.final.pdf" → "pdf"; names without a dot have no extension. */
export function extension(name: string): string {
  const index = name.lastIndexOf('.');
  return index > 0 ? name.slice(index + 1).toLowerCase() : '';
}

/** Name without its extension. */
export function stem(name: string): string {
  const index = name.lastIndexOf('.');
  return index > 0 ? name.slice(0, index) : name;
}

/**
 * A name that does not collide with `taken`, following the file manager
 * convention: "untitled folder", "untitled folder 2", "photo copy.png", …
 */
export function uniqueName(name: string, taken: Iterable<string>, suffix = ''): string {
  const existing = new Set(taken);
  const ext = extension(name);
  const base = ext ? stem(name) : name;
  const make = (n: number) => {
    const counter = n === 1 ? '' : ` ${n}`;
    return `${base}${suffix}${counter}${ext ? `.${ext}` : ''}`;
  };
  let n = 1;
  let candidate = suffix ? make(1) : name;
  while (existing.has(candidate)) candidate = make(++n);
  return candidate;
}

/** The home folder shown with a tilde, e.g. "~/Documents". */
export function displayPath(path: string, home: string): string {
  if (path === home) return '~';
  if (path.startsWith(`${home}/`)) return `~${path.slice(home.length)}`;
  return path;
}
