/**
 * A book's stylesheets, with every url() pointed at a blob of the book's own
 * file and anything remote removed. The frame's Content Security Policy would
 * block a remote load anyway; this also stops it being attempted.
 */
import { isExternal, resolveHref } from './paths';

export interface CssAssets {
  /** A URL for a file in the book, or null if it isn't there. */
  asset: (path: string) => Promise<string | null>;
  /** The text of another stylesheet in the book. */
  text: (path: string) => Promise<string | null>;
}

const MAX_IMPORT_DEPTH = 6;

function unquote(value: string): string {
  return value.trim().replace(/^['"]|['"]$/g, '');
}

async function replaceAsync(
  text: string,
  pattern: RegExp,
  replacer: (match: RegExpExecArray) => Promise<string>,
): Promise<string> {
  const parts: string[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(last, match.index), await replacer(match));
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return parts.join('');
}

/**
 * Hands over to the reader what a publisher's stylesheet would otherwise fix:
 * justified text is the reader's call, and a bare `serif` means the browser's Times.
 */
export function readerChoices(css: string): string {
  return css
    .replace(/text-align\s*:\s*justify\s*(!\s*important)?\s*;?/gi, '')
    .replace(/(font-family\s*:(?:[^;{}]*,)?\s*)serif\b/gi, '$1var(--nb-serif, serif)');
}

export async function rewriteCss(
  source: string,
  base: string,
  assets: CssAssets,
  depth = 0,
): Promise<string> {
  const noComments = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@charset[^;]*;/gi, '');
  const imported = await replaceAsync(
    noComments,
    /@import\s+(?:url\(\s*([^)]*?)\s*\)|(['"][^'"]*['"]))[^;]*;/gi,
    async (match) => {
      const href = unquote(match[1] ?? match[2] ?? '');
      if (!href || isExternal(href) || depth >= MAX_IMPORT_DEPTH) return '';
      const path = resolveHref(base, href).path;
      const text = await assets.text(path);
      return text === null ? '' : rewriteCss(text, path, assets, depth + 1);
    },
  );
  const rewritten = await replaceAsync(imported, /url\(\s*([^)]*?)\s*\)/gi, async (match) => {
    const href = unquote(match[1] ?? '');
    if (href.startsWith('data:')) return `url("${href}")`;
    if (href.startsWith('#')) return match[0];
    if (!href || isExternal(href)) return 'none';
    const url = await assets.asset(resolveHref(base, href).path);
    return url ? `url("${url}")` : 'none';
  });
  // Stays inside its <style> element when the page is serialised.
  return readerChoices(rewritten).replace(/<\/(style)/gi, '<\\/$1');
}
