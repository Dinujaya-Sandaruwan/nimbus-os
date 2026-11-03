/** Paths inside an EPUB, which are relative, URL-encoded and often untidy. */

export function dirOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash + 1);
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function collapse(path: string): string {
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

export function isExternal(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href.trim()) || href.trim().startsWith('//');
}

export interface ResolvedHref {
  /** The file inside the book; empty for a link within the same file. */
  path: string;
  fragment: string | null;
}

/** Resolves a relative, possibly URL-encoded `href` found in the file `base`. */
export function resolveHref(base: string, href: string): ResolvedHref {
  const trimmed = href.trim().replace(/\\/g, '/');
  const hash = trimmed.indexOf('#');
  const fragment = hash < 0 ? null : safeDecode(trimmed.slice(hash + 1)) || null;
  const noHash = hash < 0 ? trimmed : trimmed.slice(0, hash);
  const query = noHash.indexOf('?');
  const raw = safeDecode(query < 0 ? noHash : noHash.slice(0, query));
  if (!raw) return { path: base, fragment };
  return { path: collapse(raw.startsWith('/') ? raw : dirOf(base) + raw), fragment };
}
